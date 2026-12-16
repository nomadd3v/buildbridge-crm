import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import { App } from './app';
import { CallService } from './data/call.service';

// Shell test with Firebase stubbed out: signed out shows the sign-in form.
describe('App', () => {
  it('shows the sign-in form when signed out', async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: CallService, useValue: { user: signal(null), calls: signal([]) } },
        { provide: Auth, useValue: {} },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Call Desk');
    expect(el.querySelector('app-login')).toBeTruthy();
  });
});
