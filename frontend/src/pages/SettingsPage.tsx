import React, { useState } from 'react';
import { Save, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';

export const SettingsPage: React.FC = () => {
  const { addToast } = useApp();
  const [pollingInterval, setPollingInterval] = useState('3000');
  const [defaultBrowser, setDefaultBrowser] = useState('Chromium');
  const [maxConcurrency, setMaxConcurrency] = useState('4');
  const [autoCaptureVideo, setAutoCaptureVideo] = useState(true);
  const [strictDomainLock, setStrictDomainLock] = useState(true);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addToast({
      title: 'Preferences saved',
      description: 'Agent runtime settings updated locally.',
      type: 'success',
    });
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-white">Settings</h2>
        <p className="mt-1 text-sm text-slate-400">
          Configure Playwright worker defaults and safety guardrails.
        </p>
      </div>

      {/* Execution Preferences */}
      <Card>
        <CardHeader
          title="Playwright & Agent Defaults"
          description="Baseline settings applied to new autonomous testing sessions"
        />
        <form onSubmit={handleSave} className="space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Default Browser
              </label>
              <select
                value={defaultBrowser}
                onChange={(e) => setDefaultBrowser(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="Chromium">Chromium</option>
                <option value="Firefox">Firefox</option>
                <option value="WebKit">WebKit</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Polling Interval (ms)
              </label>
              <input
                type="number"
                value={pollingInterval}
                onChange={(e) => setPollingInterval(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Max Parallel Workers
              </label>
              <input
                type="number"
                min={1}
                max={16}
                value={maxConcurrency}
                onChange={(e) => setMaxConcurrency(e.target.value)}
                className="h-9 w-full rounded-lg border border-[#2B3648] bg-[#0B0F19] px-3 font-mono text-xs text-slate-100 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-[#1F2937] pt-4">
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F19] px-4 py-3">
              <div>
                <p className="text-xs font-medium text-slate-200">Auto-capture trace & screenshots</p>
                <p className="text-[11px] text-slate-500">Save PNG evidence for every assertion failure.</p>
              </div>
              <input
                type="checkbox"
                checked={autoCaptureVideo}
                onChange={(e) => setAutoCaptureVideo(e.target.checked)}
                className="premium-switch"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#1F2937] bg-[#0B0F19] px-4 py-3">
              <div className="flex items-start gap-2.5">
                <Shield className="mt-0.5 h-4 w-4 text-emerald-400" />
                <div>
                  <p className="text-xs font-medium text-slate-200">Strict authorized domain lock</p>
                  <p className="text-[11px] text-slate-500">Prevent agents from navigating outside configured hostnames.</p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={strictDomainLock}
                onChange={(e) => setStrictDomainLock(e.target.checked)}
                className="premium-switch"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" size="sm" icon={<Save className="h-3.5 w-3.5" />}>
              Save Preferences
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};
