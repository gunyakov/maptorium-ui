<template>
  <q-dialog ref="dialogRef" @hide="onDialogHide" :maximized="$q.screen.lt.sm">
    <q-card class="q-dialog-plugin proxy-dialog-card">
      <q-card-section class="text-h6">{{ t('dialog.proxy.title') }}</q-card-section>

      <q-card-section v-if="settings" class="q-pt-none">
        <div class="text-caption text-grey-8">{{ t('dialog.proxy.hint') }}</div>
        <q-checkbox v-model="settings.enable" class="q-mt-sm" :label="t('dialog.proxy.enable')" />

        <div class="row q-col-gutter-md q-mt-xs">
          <div class="col-12 col-md-4">
            <q-select
              v-model="settings.server.protocol"
              :options="proxyProtocols"
              outlined
              dense
              :disable="!settings.enable"
              :label="t('dialog.job.main.proxy_protocol')"
            />
          </div>
          <div class="col-12 col-md-4">
            <q-input
              v-model="settings.server.host"
              outlined
              dense
              :disable="!settings.enable"
              :label="t('dialog.job.main.proxy_host')"
            />
          </div>
          <div class="col-12 col-md-4">
            <q-input
              v-model.number="settings.server.port"
              type="number"
              outlined
              dense
              :disable="!settings.enable"
              :label="t('dialog.job.main.proxy_port')"
            />
          </div>
        </div>

        <q-checkbox
          v-model="settings.authRequired"
          class="q-mt-sm"
          :disable="!settings.enable"
          :label="t('dialog.job.main.proxy_auth')"
        />
        <div class="row q-col-gutter-md q-mt-xs">
          <div class="col-12 col-md-6">
            <q-input
              v-model="settings.auth.username"
              outlined
              dense
              :disable="!settings.enable || !settings.authRequired"
              :label="t('dialog.job.main.proxy_user')"
            />
          </div>
          <div class="col-12 col-md-6">
            <q-input
              v-model="settings.auth.password"
              type="password"
              outlined
              dense
              :disable="!settings.enable || !settings.authRequired"
              :label="t('dialog.job.main.proxy_password')"
            />
          </div>
        </div>

        <q-checkbox
          v-model="settings.tor.enable"
          class="q-mt-sm"
          :disable="!settings.enable"
          :label="t('dialog.proxy.tor')"
        />
        <div class="row q-col-gutter-md q-mt-xs">
          <div class="col-12 col-md-8">
            <q-input
              v-model="settings.tor.password"
              type="password"
              outlined
              dense
              :disable="!settings.enable || !settings.tor.enable"
              :label="t('dialog.proxy.tor_password')"
            />
          </div>
          <div class="col-12 col-md-4">
            <q-input
              v-model.number="settings.tor.controlPort"
              type="number"
              outlined
              dense
              :disable="!settings.enable || !settings.tor.enable"
              :label="t('dialog.proxy.tor_port')"
            />
          </div>
        </div>
      </q-card-section>

      <q-card-actions align="right">
        <q-btn color="primary" :disable="!settings || saving" :label="t('dialog.actions.ok')" @click="onOKClick" />
        <q-btn color="primary" :label="t('dialog.actions.cancel')" @click="onDialogCancel" />
      </q-card-actions>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useDialogPluginComponent } from 'quasar';
import request from 'src/API/ajax';
import Alerts from 'src/alerts';
import { t } from 'src/i18n';

/** server.json → network.proxy, as GET/POST /core/proxy carry it. */
interface ServerProxySettings {
  enable: boolean;
  server: { protocol: string; host: string; port: number };
  authRequired: boolean;
  auth: { username: string; password: string };
  tor: { enable: boolean; password: string; controlPort: number };
}

defineOptions({
  name: 'ServerProxyDialog',
});

defineEmits([...useDialogPluginComponent.emits]);

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent();

// What the server can use; `socks` resolves names on the proxy (Tor needs it).
const proxyProtocols = ['socks', 'socks5', 'socks4', 'http', 'https'];

const settings = ref<ServerProxySettings | null>(null);
const saving = ref(false);

onMounted(async () => {
  const loaded = await request<ServerProxySettings>('core.proxy');
  if (!loaded || typeof loaded !== 'object') {
    Alerts.error('request.core.proxy.load_failed');
    return;
  }
  if (!loaded.server.protocol) loaded.server.protocol = 'socks';
  settings.value = loaded;
});

// The dialog stays open when the server refuses, so the entry can be fixed.
async function onOKClick() {
  if (!settings.value) return;
  saving.value = true;
  const saved = await request('core.proxy', settings.value, 'post', true);
  saving.value = false;
  if (saved) onDialogOK({ data: true });
}
</script>

<style scoped>
.proxy-dialog-card {
  width: min(95vw, 640px);
  max-width: 95vw;
}
</style>
