import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { TimeoutError } from 'rxjs';
import { ApiService, apiErrorMessage } from './api.service';
import { BoardCache, BoardState, emptyBoard } from './board-cache';
import { Session, Task, TaskMutation, newId } from './task.models';

type Connection = 'connecting' | 'online' | 'offline' | 'error';

interface ActiveBoard {
  session: Session;
  key: string;
  ready: boolean;
  running: boolean;
}

function applyTask(tasks: Map<string, Task>, operation: TaskMutation): void {
  if (operation.method === 'DELETE') {
    tasks.delete(operation.clientId);
  } else {
    tasks.set(operation.task.client_id, operation.task);
  }
}

@Injectable({ providedIn: 'root' })
export class BoardSyncService {
  private readonly api = inject(ApiService);
  private readonly cache = new BoardCache();
  private readonly state = signal<BoardState>(emptyBoard());
  private active?: ActiveBoard;
  private poll?: ReturnType<typeof setInterval>;

  readonly connection = signal<Connection>('connecting');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly blocked = signal(false);
  readonly expired = signal(false);
  readonly pending = computed(() => this.state().queue.length);
  readonly tasks = computed(() => {
    const state = this.state();
    const tasks = new Map(state.remote.map(task => [task.client_id, task]));
    state.queue.forEach(operation => applyTask(tasks, operation));
    return Array.from(tasks.values());
  });

  private readonly online = () => void this.sync();
  private readonly offline = () => this.connection.set('offline');

  async open(session: Session): Promise<void> {
    if (session.token === this.active?.session.token) {
      await this.sync();
      return;
    }
    this.close();
    const active = { session, key: JSON.stringify([session.baseUrl, session.user.id]), ready: false, running: false };
    this.active = active;
    this.loading.set(true);
    this.connection.set(navigator.onLine ? 'connecting' : 'offline');
    try {
      const cached = await this.cache.read(active.key);
      if (this.active !== active) return;
      this.state.set(cached);
      active.ready = true;
      window.addEventListener('online', this.online);
      window.addEventListener('offline', this.offline);
      this.poll = setInterval(() => {
        if (!this.blocked()) void this.sync();
      }, 15000);
      await this.sync();
    } catch (error) {
      if (this.active !== active) return;
      this.connection.set('error');
      this.error.set('No se pudo abrir el almacenamiento local. ' + apiErrorMessage(error));
    } finally {
      if (this.active === active) this.loading.set(false);
    }
  }

  close(): void {
    this.active = undefined;
    window.removeEventListener('online', this.online);
    window.removeEventListener('offline', this.offline);
    clearInterval(this.poll);
    this.state.set(emptyBoard());
    this.error.set('');
    this.blocked.set(false);
    this.expired.set(false);
    this.loading.set(false);
  }

  save(task: Task, creating: boolean): Promise<void> {
    return this.enqueue({ id: newId(), method: creating ? 'POST' : 'PUT', task });
  }

  remove(clientId: string): Promise<void> {
    return this.enqueue({ id: newId(), method: 'DELETE', clientId });
  }

  private async enqueue(operation: TaskMutation): Promise<void> {
    const active = this.active;
    if (!active?.ready || this.expired()) throw new Error('Vuelve a abrir el tablero con una sesión válida.');
    await this.update(active, state => ({ ...state, queue: [...state.queue, operation] }));
    if (!this.blocked()) void this.sync();
  }

  async discardBlocked(): Promise<void> {
    const active = this.active;
    const operation = this.state().queue[0];
    if (!active || !operation || !this.blocked() || active.running) return;
    await this.update(active, state => ({
      ...state, queue: state.queue.filter(item => item.id !== operation.id)
    }));
    if (this.active === active) await this.sync();
  }

  async sync(): Promise<void> {
    const active = this.active;
    if (!active?.ready || active.running || this.expired()) return;
    if (!navigator.onLine) {
      this.connection.set('offline');
      return;
    }
    active.running = true;
    this.loading.set(true);
    this.blocked.set(false);
    this.error.set('');
    let sending = false;
    try {
      const stored = await this.cache.read(active.key);
      if (this.active !== active) return;
      this.state.set(stored);
      while (this.active === active) {
        const operation = this.state().queue[0];
        if (!operation) break;
        sending = true;
        await this.api.apply(active.session, operation);
        if (this.active !== active) return;
        await this.update(active, state => {
          const remote = new Map(state.remote.map(task => [task.client_id, task]));
          applyTask(remote, operation);
          return { remote: Array.from(remote.values()), queue: state.queue.filter(item => item.id !== operation.id) };
        });
        sending = false;
      }

      if (this.active !== active) return;
      const remote = await this.api.getTareas(active.session);
      if (this.active !== active) return;
      await this.update(active, state => ({ ...state, remote }));
      if (this.active === active) this.connection.set(navigator.onLine ? 'online' : 'offline');
    } catch (error) {
      if (this.active !== active) return;
      const status = error instanceof HttpErrorResponse ? error.status : undefined;
      this.expired.set(status === 401);
      this.blocked.set(sending && status !== undefined && [400, 404, 409, 413, 422].includes(status));
      this.connection.set(!navigator.onLine || status === 0 || error instanceof TimeoutError ? 'offline' : 'error');
      this.error.set(apiErrorMessage(error));
    } finally {
      active.running = false;
      if (this.active === active) {
        this.loading.set(false);
        if (this.connection() === 'online' && this.pending() > 0) void this.sync();
      }
    }
  }

  private async update(active: ActiveBoard, change: (state: BoardState) => BoardState): Promise<void> {
    const state = await this.cache.update(active.key, change);
    if (this.active === active) this.state.set(state);
  }
}
