<template>
  <q-dialog :model-value="open" persistent backdrop-filter="blur(4px) grayscale(100%)">
    <q-card style="min-width: 320px">
      <q-form @submit="submit">
        <q-card-section class="text-h6">
          {{ auth.setup ? t('auth.setup_title') : t('auth.login_title') }}
        </q-card-section>
        <q-card-section class="q-gutter-sm">
          <div v-if="auth.setup" class="text-caption">{{ t('auth.setup_hint') }}</div>
          <q-input v-model="name" :label="t('auth.name')" autofocus autocomplete="username" />
          <q-input
            v-model="password"
            type="password"
            :label="t('auth.password')"
            :autocomplete="auth.setup ? 'new-password' : 'current-password'"
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn
            type="submit"
            color="primary"
            :loading="busy"
            :label="auth.setup ? t('auth.create') : t('auth.login')"
          />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useAuthStore } from 'src/stores/auth';

const { t } = useI18n();
const auth = useAuthStore();
const name = ref('');
const password = ref('');
const busy = ref(false);

const open = computed(() => auth.ready && auth.user === null);

async function submit() {
  busy.value = true;
  try {
    if (await auth.login(name.value, password.value)) password.value = '';
  } finally {
    busy.value = false;
  }
}
</script>
