import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Login } from './login/login';

// Sign-in page renders without Firebase (Auth only loads when the rep signs in).
describe('Login', () => {
  it('shows the BuildBridge sign-in form', async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Login);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('Sign in to BuildBridge CRM');
    expect(el.querySelector('input[type=email]')).toBeTruthy();
    expect((el.querySelector('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);
  });
});
