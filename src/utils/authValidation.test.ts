import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAuthEmail,
  validateEmailFormat,
  validateSignInInput,
  validateSignUpInput,
  isDuplicateSignUpResponse,
  normalizeSupabaseAuthError,
  resolveProtectedRouteState,
} from './authValidation.ts';

test('validateEmailFormat normalizes and validates emails strictly', () => {
  assert.equal(normalizeAuthEmail('  Owner@MilecarePOS.co.tz '), 'owner@milecarepos.co.tz');
  assert.equal(validateEmailFormat('').valid, false);
  assert.equal(validateEmailFormat('not-an-email').valid, false);
  assert.equal(validateEmailFormat('amina@milecarepos.co.tz').valid, true);
});

test('validateSignInInput rejects missing email or empty password', () => {
  assert.equal(validateSignInInput({ email: 'bad', password: 'secret' }).valid, false);
  assert.equal(validateSignInInput({ email: 'user@example.com', password: '' }).valid, false);
  assert.equal(validateSignInInput({ email: 'user@example.com', password: 'secret' }).valid, true);
});

test('validateSignUpInput enforces name, valid email, password length, and matching confirmation', () => {
  assert.equal(
    validateSignUpInput({
      fullName: 'A',
      email: 'user@example.com',
      password: 'Password123',
    }).valid,
    false
  );

  assert.equal(
    validateSignUpInput({
      fullName: 'Amina Mohamedi',
      email: 'user@example.com',
      password: '123',
    }).valid,
    false
  );

  assert.equal(
    validateSignUpInput({
      fullName: 'Amina Mohamedi',
      email: 'user@example.com',
      password: 'Password123',
      confirmPassword: 'DifferentPassword',
    }).valid,
    false
  );

  assert.equal(
    validateSignUpInput({
      fullName: 'Amina Mohamedi',
      email: 'User@Example.com',
      password: 'Password123',
      confirmPassword: 'Password123',
    }).valid,
    true
  );
});

test('isDuplicateSignUpResponse detects Supabase empty identities array for existing accounts', () => {
  assert.equal(isDuplicateSignUpResponse({ user: { identities: [] } }), true);
  assert.equal(isDuplicateSignUpResponse({ user: { identities: [{ id: 'id-1' }] } }), false);
  assert.equal(isDuplicateSignUpResponse({ user: null }), false);
});

test('normalizeSupabaseAuthError returns user-friendly error messages for invalid credentials and duplicates', () => {
  assert.equal(
    normalizeSupabaseAuthError('Invalid login credentials', 'signin'),
    'Invalid email or password. Please try again.'
  );
  assert.equal(
    normalizeSupabaseAuthError('User already registered', 'signup'),
    'An account with this email already exists. Please sign in instead.'
  );
  assert.equal(
    normalizeSupabaseAuthError('Email not confirmed', 'signin'),
    'Email not confirmed. Please open the verification link sent to your inbox before signing in.'
  );
});

test('resolveProtectedRouteState enforces login redirect when unauthenticated and dashboard when authenticated', () => {
  const unauthDashboard = resolveProtectedRouteState({
    pathname: '/dashboard',
    isAuthenticated: false,
  });
  assert.equal(unauthDashboard.redirectPath, '/login');
  assert.equal(unauthDashboard.accessDeniedRedirect, true);

  const unauthLogin = resolveProtectedRouteState({
    pathname: '/login',
    isAuthenticated: false,
  });
  assert.equal(unauthLogin.redirectPath, null);
  assert.equal(unauthLogin.accessDeniedRedirect, false);

  const authLogin = resolveProtectedRouteState({
    pathname: '/login',
    isAuthenticated: true,
    activeTab: 'dashboard',
  });
  assert.equal(authLogin.redirectPath, '/dashboard');
  assert.equal(authLogin.resolvedTab, 'dashboard');

  const authInventory = resolveProtectedRouteState({
    pathname: '/inventory',
    isAuthenticated: true,
  });
  assert.equal(authInventory.redirectPath, null);
  assert.equal(authInventory.resolvedTab, 'inventory');
});
