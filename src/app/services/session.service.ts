import { Injectable, inject } from '@angular/core';
import { StorageService } from './storage.service';
import { ConfigService } from './config.service';
import { Session } from './task.models';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly storage = inject(StorageService);
  private readonly config = inject(ConfigService);
  private readonly key = 'taskstream_session';

  async current(): Promise<Session | null> {
    const session = await this.storage.get<Session>(this.key);
    return session?.baseUrl === this.config.getBaseUrl() ? session : null;
  }

  save(session: Session): Promise<void> {
    return this.storage.set(this.key, session);
  }

  clear(): Promise<void> {
    return this.storage.remove(this.key);
  }
}
