<template>
  <template v-if="auth.user">
    <q-btn-dropdown dense flat no-caps icon="person" :label="auth.user.name">
      <q-list dense>
        <q-item clickable v-close-popup @click="passwordOpen = true">
          <q-item-section>{{ t('auth.change_password') }}</q-item-section>
        </q-item>
        <q-item v-if="auth.user.admin" clickable v-close-popup @click="openUsers">
          <q-item-section>{{ t('auth.users') }}</q-item-section>
        </q-item>
        <q-separator />
        <q-item clickable v-close-popup @click="auth.logout()">
          <q-item-section>{{ t('auth.logout') }}</q-item-section>
        </q-item>
      </q-list>
    </q-btn-dropdown>

    <q-dialog v-model="passwordOpen">
      <q-card style="min-width: 320px">
        <q-form @submit="changePassword">
          <q-card-section class="text-h6">{{ t('auth.change_password') }}</q-card-section>
          <q-card-section class="q-gutter-sm">
            <q-input
              v-model="currentPassword"
              type="password"
              :label="t('auth.current_password')"
              autocomplete="current-password"
            />
            <q-input
              v-model="newPassword"
              type="password"
              :label="t('auth.new_password')"
              autocomplete="new-password"
            />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn type="submit" color="primary" :label="t('dialog.actions.ok')" />
            <q-btn flat color="primary" :label="t('dialog.actions.cancel')" v-close-popup />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <q-dialog v-model="usersOpen">
      <q-card style="min-width: 360px">
        <q-card-section class="text-h6">{{ t('auth.users') }}</q-card-section>
        <q-list separator>
          <q-item v-for="user in users" :key="user.ID">
            <q-item-section>
              <q-item-label>
                {{ user.name }}
                <span v-if="user.ID === auth.user.ID" class="text-grey">({{ t('auth.you') }})</span>
              </q-item-label>
              <q-item-label v-if="user.admin" caption>{{ t('auth.admin') }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <q-btn
                v-if="user.ID !== auth.user.ID"
                flat
                dense
                icon="delete"
                :title="t('auth.delete_user')"
                @click="deleteUser(user)"
              />
            </q-item-section>
          </q-item>
        </q-list>
        <q-form @submit="addUser">
          <q-card-section class="q-gutter-sm">
            <div class="text-subtitle2">{{ t('auth.add_user') }}</div>
            <q-input v-model="newName" dense :label="t('auth.name')" autocomplete="off" />
            <q-input
              v-model="newUserPassword"
              dense
              type="password"
              :label="t('auth.password')"
              autocomplete="new-password"
            />
            <q-checkbox v-model="newAdmin" :label="t('auth.admin')" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn type="submit" color="primary" :label="t('auth.add_user')" />
            <q-btn flat color="primary" :label="t('dialog.actions.cancel')" v-close-popup />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </template>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useQuasar } from 'quasar';
import request from 'src/API/ajax';
import { useAuthStore, type User } from 'src/stores/auth';

const { t } = useI18n();
const $q = useQuasar();
const auth = useAuthStore();

const passwordOpen = ref(false);
const currentPassword = ref('');
const newPassword = ref('');

const usersOpen = ref(false);
const users = ref<Array<User>>([]);
const newName = ref('');
const newUserPassword = ref('');
const newAdmin = ref(false);

async function changePassword() {
  const body = { password: currentPassword.value, newPassword: newPassword.value };
  if (await request('auth.password', body, 'post', true)) {
    passwordOpen.value = false;
    currentPassword.value = '';
    newPassword.value = '';
  }
}

async function loadUsers() {
  const list = await request<Array<User>>('auth.users');
  users.value = Array.isArray(list) ? list : [];
}

async function openUsers() {
  await loadUsers();
  usersOpen.value = true;
}

async function addUser() {
  const body = { name: newName.value, password: newUserPassword.value, admin: newAdmin.value };
  if (await request('auth.users.add', body, 'post', true)) {
    newName.value = '';
    newUserPassword.value = '';
    newAdmin.value = false;
    await loadUsers();
  }
}

function deleteUser(user: User) {
  $q.dialog({
    message: t('auth.delete_confirm', { name: user.name }),
    cancel: true,
  }).onOk(() => {
    void request('auth.users.delete', { ID: user.ID }, 'post', true).then(loadUsers);
  });
}
</script>
