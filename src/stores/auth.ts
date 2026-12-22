//--------------------------------------------------------------------------
// The logged-in user. The server keeps the session in an HttpOnly cookie,
// so this store only mirrors who is logged in; it is never persisted.
//--------------------------------------------------------------------------
import { defineStore } from 'pinia';
import request from 'src/API/ajax';
import { flushPOISync, startPOISync, stopPOISync } from 'src/stores/poiSync';
import socket from 'src/API/Socket';
import CachedMap from 'src/map/CachedMap';

export interface User {
  ID: number;
  name: string;
  admin: boolean;
}

interface AuthState {
  setup: boolean;
  user: User | null;
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    // false until the server answered: no login dialog flashes at start.
    ready: false,
    // true until the server has its first user.
    setup: false,
    user: null as User | null,
  }),
  getters: {
    /** Admins change map settings, GPS, styles and download jobs; others switch maps. */
    isAdmin: (state) => state.user?.admin === true,
  },
  actions: {
    async refresh() {
      const state = await request<AuthState>('auth.state');
      if (state && typeof state === 'object') {
        this.setup = state.setup;
        await this.enter(state.user);
      }
      this.ready = true;
    },
    async login(name: string, password: string) {
      const key = this.setup ? 'auth.setup' : 'auth.login';
      const user = await request<User>(key, { name, password }, 'post', true);
      if (!user || typeof user !== 'object') return false;
      this.setup = false;
      await this.enter(user);
      return true;
    },
    async logout() {
      await flushPOISync();
      await request('auth.logout', {}, 'post', true);
      await this.enter(null);
    },
    async enter(user: User | null) {
      if (this.user?.ID === user?.ID) return;
      stopPOISync();
      CachedMap.clear();
      this.user = user;
      // The server learns who is on a socket from the cookie of its handshake,
      // and sends a user's own events (cached-map view) only there.
      socket.disconnect().connect();
      if (user) await startPOISync();
    },
  },
});

export type AuthStore = ReturnType<typeof useAuthStore>;
