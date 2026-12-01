import { DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { IonContent, IonHeader, IonProgressBar, IonTitle, IonToolbar } from '@ionic/angular';
import { BoardSyncService } from '../services/board-sync.service';
import { SessionService } from '../services/session.service';
import { BOARD_COLUMNS } from '../services/task.models';

@Component({
  selector: 'app-tab3',
  templateUrl: './tab3.page.html',
  styleUrls: ['./tab3.page.scss'],
  imports: [DecimalPipe, IonContent, IonHeader, IonProgressBar, IonTitle, IonToolbar]
})
export class Tab3Page {
  readonly board = inject(BoardSyncService);
  private readonly sessions = inject(SessionService);

  readonly counts = computed(() => BOARD_COLUMNS.map(column => ({
    ...column,
    count: this.board.tasks().filter(task => task.columna === column.id).length
  })));
  readonly total = computed(() => this.board.tasks().length);
  readonly progress = computed(() => {
    const completed = this.counts().find(column => column.id === 'done-column')?.count ?? 0;
    return this.total() === 0 ? 0 : completed / this.total();
  });

  async ionViewWillEnter(): Promise<void> {
    const session = await this.sessions.current();
    if (session) await this.board.open(session);
  }
}
