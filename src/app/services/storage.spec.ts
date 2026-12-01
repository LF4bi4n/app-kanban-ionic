import { TestBed } from '@angular/core/testing';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  it('persists and removes an isolated preference', async () => {
    const storage = TestBed.inject(StorageService);
    const key = 'taskstream_storage_spec';
    await storage.set(key, { pending: 2 });
    expect(await storage.get(key)).toEqual({ pending: 2 });
    await storage.remove(key);
    expect(await storage.get(key)).toBeNull();
  });
});
