import { Task, TaskMutation } from './task.models';

export interface BoardState {
  remote: Task[];
  queue: TaskMutation[];
}

export function emptyBoard(): BoardState {
  return { remote: [], queue: [] };
}

export class BoardCache {
  private database?: Promise<IDBDatabase>;

  read(key: string): Promise<BoardState> {
    return this.access(key);
  }

  update(key: string, change: (state: BoardState) => BoardState): Promise<BoardState> {
    return this.access(key, change);
  }

  private open(): Promise<IDBDatabase> {
    return this.database ??= new Promise((resolve, reject) => {
      const request = indexedDB.open('taskstream', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('boards');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        this.database = undefined;
        reject(request.error);
      };
    });
  }

  private async access(key: string, change?: (state: BoardState) => BoardState): Promise<BoardState> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('boards', change ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('boards');
      const request = store.get(key);
      let state = emptyBoard();
      transaction.oncomplete = () => resolve(state);
      transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el tablero en el dispositivo.'));
      request.onsuccess = () => {
        state = request.result as BoardState | undefined ?? emptyBoard();
        if (change) {
          state = change(state);
          store.put(state, key);
        }
      };
    });
  }
}
