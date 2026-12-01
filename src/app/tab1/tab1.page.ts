import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AlertController, IonBadge, IonButton, IonButtons, IonContent, IonHeader,
  IonProgressBar, IonSpinner, IonTitle, IonToolbar
} from '@ionic/angular';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { ApiService, apiErrorMessage } from '../services/api.service';
import { BoardSyncService } from '../services/board-sync.service';
import { SessionService } from '../services/session.service';
import { BOARD_COLUMNS, ColumnId, Task, User, newId } from '../services/task.models';
import { prepareTaskPhoto } from '../services/task-photo';

@Component({
  selector: 'app-tab1',
  templateUrl: './tab1.page.html',
  styleUrls: ['./tab1.page.scss'],
  imports: [
    FormsModule, RouterLink, IonBadge, IonButton, IonButtons, IonContent, IonHeader,
    IonProgressBar, IonSpinner, IonTitle, IonToolbar
  ]
})
export class Tab1Page {
  readonly board = inject(BoardSyncService);
  private readonly api = inject(ApiService);
  private readonly sessions = inject(SessionService);
  private readonly alerts = inject(AlertController);
  private readonly router = inject(Router);

  readonly native = Capacitor.isNativePlatform();
  readonly search = signal('');
  readonly error = signal('');
  readonly saving = signal(false);
  readonly processingPhoto = signal(false);
  readonly users = signal<User[]>([]);
  readonly editor = signal<{ task: Task; creating: boolean } | null>(null);
  readonly groups = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    const tasks = this.board.tasks().filter(task =>
      [task.title, task.summary, task.details, task.assignee_name].some(value => value?.toLocaleLowerCase().includes(term))
    );
    return BOARD_COLUMNS.map(column => ({ ...column, tasks: tasks.filter(task => task.columna === column.id) }));
  });

  async ionViewWillEnter(): Promise<void> {
    try {
      const session = await this.sessions.current();
      if (!session) {
        await this.router.navigateByUrl('/login', { replaceUrl: true });
        return;
      }
      void this.api.getUsuarios(session).then(users => this.users.set(users)).catch(() => this.users.set([]));
      await this.board.open(session);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  create(column: ColumnId): void {
    this.error.set('');
    this.editor.set({
      creating: true,
      task: {
        client_id: newId(), title: '', summary: '', details: '', columna: column,
        priority_level: 'Low', due_date: null, assignee_name: '', photo: null
      }
    });
  }

  edit(task: Task): void {
    this.error.set('');
    this.editor.set({ task: { ...task, due_date: task.due_date?.slice(0, 10) ?? null }, creating: false });
  }

  cancel(): void {
    this.editor.set(null);
    this.error.set('');
  }

  async save(): Promise<void> {
    const editor = this.editor();
    if (!editor || !editor.task.title.trim() || this.saving() || this.processingPhoto()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.board.save({ ...editor.task, title: editor.task.title.trim(), due_date: editor.task.due_date || null }, editor.creating);
      this.editor.set(null);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  dragTask(event: DragEvent, task: Task): void {
    event.dataTransfer?.setData('application/x-taskstream-task', task.client_id);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  allowDrop(event: DragEvent): void {
    if (event.dataTransfer?.types.includes('application/x-taskstream-task') && !this.board.expired()) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
    }
  }

  async dropTask(event: DragEvent, column: ColumnId): Promise<void> {
    event.preventDefault();
    const id = event.dataTransfer?.getData('application/x-taskstream-task');
    const task = this.board.tasks().find(item => item.client_id === id);
    if (!task || task.columna === column) return;
    this.error.set('');
    try {
      await this.board.save({ ...task, columna: column }, false);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  async confirmDelete(task: Task): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Eliminar tarea',
      message: 'Se eliminará la tarea y su foto adjunta.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Eliminar', role: 'destructive', handler: () => void this.remove(task) }
      ]
    });
    await alert.present();
  }

  private async remove(task: Task): Promise<void> {
    this.error.set('');
    try {
      await this.board.remove(task.client_id);
      this.editor.set(null);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  async discardBlocked(): Promise<void> {
    try {
      await this.board.discardBlocked();
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  async connectAgain(): Promise<void> {
    this.board.close();
    await this.sessions.clear();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
  }

  async logout(): Promise<void> {
    try {
      const session = await this.sessions.current();
      await this.connectAgain();
      if (session && navigator.onLine) void this.api.logout(session).catch(() => undefined);
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  async fileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) await this.setPhoto(() => Promise.resolve(file));
    input.value = '';
  }

  async takePhoto(): Promise<void> {
    await this.setPhoto(async () => {
      const photo = await Camera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.Uri, width: 1024, height: 1024, quality: 80 });
      if (!photo.webPath) throw new Error('La cámara no entregó una imagen.');
      return (await fetch(photo.webPath)).blob();
    });
  }

  private async setPhoto(load: () => Promise<Blob>): Promise<void> {
    const editor = this.editor();
    if (!editor) return;
    this.error.set('');
    this.processingPhoto.set(true);
    try {
      const photo = await prepareTaskPhoto(await load());
      if (this.editor() === editor) this.editor.set({ ...editor, task: { ...editor.task, photo } });
    } catch (error) {
      this.error.set('No se pudo adjuntar la foto. ' + apiErrorMessage(error));
    } finally {
      this.processingPhoto.set(false);
    }
  }
}
