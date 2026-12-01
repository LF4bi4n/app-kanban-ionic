import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import { LoginResponse, Session, Task, TaskMutation, User } from './task.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  health(baseUrl: string): Promise<{ status: 'ok' }> {
    return firstValueFrom(this.http.get<{ status: 'ok' }>(baseUrl + '/health.php').pipe(timeout(5000)));
  }

  login(baseUrl: string, credentials: { username: string; password: string }): Promise<LoginResponse> {
    return firstValueFrom(this.http.post<LoginResponse>(baseUrl + '/login.php', credentials).pipe(timeout(8000)));
  }

  logout(session: Session): Promise<void> {
    return firstValueFrom(this.http.delete<void>(session.baseUrl + '/login.php', {
      headers: this.headers(session)
    }).pipe(timeout(4000)));
  }

  getTareas(session: Session): Promise<Task[]> {
    return firstValueFrom(this.http.get<Task[]>(session.baseUrl + '/tareas.php', {
      headers: this.headers(session)
    }).pipe(timeout(12000)));
  }

  getUsuarios(session: Session): Promise<User[]> {
    return firstValueFrom(this.http.get<User[]>(session.baseUrl + '/usuarios.php', {
      headers: this.headers(session)
    }).pipe(timeout(8000)));
  }

  apply(session: Session, operation: TaskMutation): Promise<void> {
    const url = session.baseUrl + '/tareas.php';
    const headers = this.headers(session).set('X-Operation-Id', operation.id);
    if (operation.method === 'DELETE') {
      return firstValueFrom(this.http.delete<void>(url, {
        headers, params: { client_id: operation.clientId }
      }).pipe(timeout(12000)));
    }
    return firstValueFrom(this.http.request<void>(operation.method, url, {
      headers, body: operation.task
    }).pipe(timeout(12000)));
  }

  private headers(session: Session): HttpHeaders {
    return new HttpHeaders({ Authorization: 'Bearer ' + session.token });
  }
}

export function apiErrorMessage(error: unknown): string {
  if (error instanceof TimeoutError) return 'El servidor tardó demasiado en responder.';
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No se pudo conectar con la API. Revisa la red y la URL del servidor.';
    const message: unknown = error.error?.message;
    return typeof message === 'string' ? message : 'La API devolvió el error HTTP ' + error.status + '.';
  }
  return error instanceof Error ? error.message : 'No se pudo completar la operación.';
}
