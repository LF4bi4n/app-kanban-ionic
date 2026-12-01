import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export const DEFAULT_API_URL = Capacitor.getPlatform() === 'android'
  ? 'http://10.0.2.2:8000/kanban-api'
  : 'http://127.0.0.1:8000/kanban-api';

@Injectable({ providedIn: 'root' })
export class ConfigService {
  private readonly key = 'taskstream_api_url';

  getBaseUrl(): string {
    return localStorage.getItem(this.key) ?? DEFAULT_API_URL;
  }

  normalize(value: string): string {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('Usa una URL HTTP o HTTPS sin credenciales, parámetros ni fragmento.');
    }
    return url.origin + url.pathname.replace(/\/+$/, '');
  }

  save(value: string): string {
    const baseUrl = this.normalize(value);
    localStorage.setItem(this.key, baseUrl);
    return baseUrl;
  }
}
