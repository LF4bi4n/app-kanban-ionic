import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular';
import { ApiService, apiErrorMessage } from '../services/api.service';
import { ConfigService } from '../services/config.service';
import { SessionService } from '../services/session.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [FormsModule, RouterLink, IonButton, IonContent, IonSpinner]
})
export class LoginPage {
  private readonly api = inject(ApiService);
  private readonly config = inject(ConfigService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);

  username = '';
  password = '';
  readonly error = signal('');
  readonly loading = signal(false);
  readonly baseUrl = signal('');

  async ionViewWillEnter(): Promise<void> {
    this.baseUrl.set(this.config.getBaseUrl());
    this.error.set('');
    try {
      if (await this.sessions.current()) await this.router.navigateByUrl('/tabs/tab1', { replaceUrl: true });
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    }
  }

  async login(): Promise<void> {
    if (this.loading()) return;
    this.loading.set(true);
    this.error.set('');
    try {
      const baseUrl = this.config.getBaseUrl();
      const response = await this.api.login(baseUrl, { username: this.username.trim(), password: this.password });
      await this.sessions.save({ ...response, baseUrl });
      this.password = '';
      await this.router.navigateByUrl('/tabs/tab1', { replaceUrl: true });
    } catch (error) {
      this.error.set(apiErrorMessage(error));
    } finally {
      this.loading.set(false);
    }
  }
}
