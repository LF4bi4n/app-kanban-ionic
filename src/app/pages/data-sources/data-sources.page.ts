import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { ApiService, apiErrorMessage } from '../../services/api.service';
import { BoardSyncService } from '../../services/board-sync.service';
import { SessionService } from '../../services/session.service';
import { ConfigService, DEFAULT_API_URL } from '../../services/config.service';

@Component({
  selector: 'app-data-sources',
  templateUrl: './data-sources.page.html',
  styleUrls: ['./data-sources.page.scss'],
  imports: [FormsModule, RouterLink, IonButton, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar]
})
export class DataSourcesPage {
  private readonly config = inject(ConfigService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly board = inject(BoardSyncService);
  private readonly sessions = inject(SessionService);

  url = '';
  readonly loading = signal(false);
  readonly result = signal<{ ok: boolean; message: string } | null>(null);

  ionViewWillEnter(): void {
    this.url = this.config.getBaseUrl();
    this.result.set(null);
  }

  reset(): void {
    this.url = DEFAULT_API_URL;
    this.result.set(null);
  }

  async test(): Promise<void> {
    this.loading.set(true);
    this.result.set(null);
    try {
      await this.api.health(this.config.normalize(this.url));
      this.result.set({ ok: true, message: 'La API responde y la base de datos está preparada.' });
    } catch (error) {
      this.result.set({ ok: false, message: apiErrorMessage(error) });
    } finally {
      this.loading.set(false);
    }
  }

  async save(): Promise<void> {
    try {
      const previousUrl = this.config.getBaseUrl();
      if (this.config.save(this.url) !== previousUrl) {
        this.board.close();
        await this.sessions.clear();
      }
      await this.router.navigateByUrl('/login', { replaceUrl: true });
    } catch (error) {
      this.result.set({ ok: false, message: apiErrorMessage(error) });
    }
  }
}
