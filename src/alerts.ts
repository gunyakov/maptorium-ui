//---------------------------------------------
//Wrapper for any alerts/popup windows
//---------------------------------------------
import { Notify, Loading, Dialog, QSpinnerClock, QSpinnerTail } from 'quasar';
import { t } from 'src/i18n';

export default class Alerts {
  private static _loadingShownAt = 0;
  private static _loadingMinDurationMs = 0;
  private static _loadingHideTimer: ReturnType<typeof setTimeout> | null = null;

  static _toast(
    message: string,
    type: 'positive' | 'negative' | 'warning' | 'info' | 'ongoing' = 'info',
  ) {
    Notify.create({
      message,
      type, // uses Quasar built-in colors (green, red, orange, blue, gray)
      timeout: 2500, // 2.5 seconds → auto-close
      actions: [], // no buttons at all
      position: 'bottom-right', // classic toast position (you can change to 'top', 'bottom', etc.)
      html: true, // if you need HTML inside the message
    });
  }
  constructor() {}

  static success(message: string) {
    this._toast(t(message), 'positive');
  }

  static info(message: string) {
    this._toast(t(message), 'info');
  }

  static warning(message: string) {
    this._toast(t(message), 'warning');
  }

  static error(message: string) {
    this._toast(t(message), 'negative');
  }

  static showLoading(message: string, spinnerClock: boolean = false, minDurationMs: number = 0) {
    if (this._loadingHideTimer) {
      clearTimeout(this._loadingHideTimer);
      this._loadingHideTimer = null;
    }
    this._loadingShownAt = Date.now();
    this._loadingMinDurationMs = Math.max(0, minDurationMs);
    Loading.show({
      message: t(message),
      boxClass: 'bg-grey-2 text-grey-9 text-bold',
      spinnerColor: 'teal-8',
      spinner: spinnerClock ? QSpinnerClock : QSpinnerTail,
    });
  }

  static hideLoading(immediate: boolean = false) {
    if (this._loadingHideTimer) {
      clearTimeout(this._loadingHideTimer);
      this._loadingHideTimer = null;
    }

    if (immediate) {
      this._loadingShownAt = 0;
      this._loadingMinDurationMs = 0;
      Loading.hide();
      return;
    }

    const elapsed = Date.now() - this._loadingShownAt;
    const remaining = this._loadingMinDurationMs - elapsed;
    if (remaining > 0) {
      this._loadingHideTimer = setTimeout(() => {
        this._loadingHideTimer = null;
        this._loadingShownAt = 0;
        this._loadingMinDurationMs = 0;
        Loading.hide();
      }, remaining);
      return;
    }

    this._loadingShownAt = 0;
    this._loadingMinDurationMs = 0;
    Loading.hide();
  }

  static showDialog(title: string, message: string) {
    Dialog.create({
      title: t(title),
      message: t(message),
      ok: {
        label: t('TXT_CLOSE'),
        color: 'primary',
      },
    });
  }

  static confirm(
    title: string,
    message: string,
    messageParams: Record<string, unknown> = {},
  ): Promise<boolean> {
    return new Promise((resolve) => {
      Dialog.create({
        title: t(title),
        message: t(message, messageParams),
        persistent: true,
        ok: {
          label: t('txt.confirm'),
          color: 'negative',
        },
        cancel: {
          label: t('txt.cancel'),
          color: 'primary',
          flat: true,
        },
      })
        .onOk(() => resolve(true))
        .onCancel(() => resolve(false))
        .onDismiss(() => resolve(false));
    });
  }
}
