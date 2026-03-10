"use client";

import React from "react";
import BorrowTopNav from "@/components/BorrowTopNav";
import { usePushNotifications } from "@/hooks/notifications/usePushNotifications";

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => !disabled && onChange(!checked)}
      disabled={disabled}
      className={`relative inline-flex h-7 w-14 items-center rounded-full transition-colors ${checked ? "bg-black" : "bg-gray-200"} ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span
        className={`inline-block h-6 w-6 transform rounded-full bg-white transition-transform ${checked ? "translate-x-7" : "translate-x-1"}`}
      />
    </button>
  );
}

export default function NotificationSettingsPage() {
  const [email, setEmail] = React.useState(true);
  const [sms, setSms] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [saveSuccess, setSaveSuccess] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const {
    isSupported: isPushSupported,
    isRegistered: isPushRegistered,
    isLoading: isPushLoading,
    error: pushError,
    subscribe: subscribeToPush,
    unsubscribe: unsubscribeFromPush,
  } = usePushNotifications();

  const [push, setPush] = React.useState(isPushRegistered);

  // Sync push state with registration status
  React.useEffect(() => {
    setPush(isPushRegistered);
  }, [isPushRegistered]);

  const dirty = email !== true || push !== isPushRegistered || sms !== false; // initial defaults above

  const handlePushToggle = async (enabled: boolean) => {
    setPush(enabled);
    setSaveError(null);

    if (enabled) {
      // Subscribe to push notifications
      const result = await subscribeToPush();
      if (!result) {
        setPush(false); // Revert if subscription failed
        setSaveError(pushError || "Failed to enable push notifications");
      }
    } else {
      // Unsubscribe from push notifications
      const success = await unsubscribeFromPush();
      if (!success) {
        setPush(true); // Revert if unsubscription failed
        setSaveError(pushError || "Failed to disable push notifications");
      }
    }
  };

  const handleSave = async () => {
    if (!dirty) return;

    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);

    try {
      // Save email and SMS preferences (implement API call when ready)
      // For now, just handle push notifications
      if (push !== isPushRegistered) {
        await handlePushToggle(push);
      }

      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setSaveError(err?.message || "Failed to save notification settings");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh">
      <main className="px-3 text-left">
        <div className="sticky top-0 z-20 bg-white/80 backdrop-blur supports-[backdrop-filter]:bg-white/60">
          <BorrowTopNav title="Notification settings" showBack />
        </div>

        <section className="mx-auto mt-6 max-w-[560px] space-y-10">
          <div className="flex items-center justify-between">
            <div className="text-[22px] font-medium leading-6">Email notifications</div>
            <Toggle checked={email} onChange={setEmail} />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <div className="text-[22px] font-medium leading-6">Push notifications</div>
              {!isPushSupported && (
                <div className="text-[12px] text-gray-500 mt-1">
                  {pushError || "Not supported in this browser"}
                </div>
              )}
              {isPushSupported && pushError && (
                <div className="text-[12px] text-red-600 mt-1">{pushError}</div>
              )}
            </div>
            <Toggle 
              checked={push} 
              onChange={handlePushToggle} 
              disabled={!isPushSupported || isPushLoading}
            />
          </div>
          {/* <div className="flex items-center justify-between">
            <div className="text-[22px] font-medium leading-6">SMS notifications</div>
            <Toggle checked={sms} onChange={setSms} />
          </div> */}
        </section>

        <div className="fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),8px)+64px)]">
          <div className="mx-auto w-full max-w-[560px] bg-white/80 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 backdrop-blur supports-[backdrop-filter]:bg-white/60">
            {saveError && (
              <div className="mb-2 text-[12px] text-red-600 text-center">{saveError}</div>
            )}
            {saveSuccess && (
              <div className="mb-2 text-[12px] text-green-600 text-center">Settings saved successfully!</div>
            )}
            <button
              type="button"
              disabled={!dirty || saving || isPushLoading}
              className={`w-full rounded-[20px] px-4 py-4 text-[16px] font-semibold ${dirty && !saving && !isPushLoading ? "bg-[#2200FF] text-white cursor-pointer" : "bg-gray-200 text-gray-500 cursor-not-allowed"}`}
              onClick={handleSave}
            >
              {saving || isPushLoading ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}


