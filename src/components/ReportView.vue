<script setup lang="ts">
import { computed, ref } from 'vue';
import { uiStrings } from '../i18n/ui';
import type { CheckGroup, Finding, FindingStatus, Locale, ReportDocument } from '../lib/normalize/types';

const props = defineProps<{
  report: ReportDocument;
  shareUrl?: string | null;
  locale: Locale;
}>();

const t = computed(() => uiStrings(props.locale).report);

const GROUP_ORDER: CheckGroup[] = ['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media'];
const SUMMARY_ORDER: FindingStatus[] = ['fail', 'warn', 'pass', 'info', 'skip'];

const groups = computed(() =>
  GROUP_ORDER.map((group) => ({
    group,
    label: t.value.groups[group],
    items: props.report.checks.filter((check) => check.group === group),
  })).filter((entry) => entry.items.length > 0),
);

const summaryItems = computed(() =>
  SUMMARY_ORDER.map((status) => ({
    status,
    label: t.value.summaryLabels[status],
    count: props.report.summary[status],
  })).filter((item) => item.count > 0),
);

const formattedDate = computed(() => {
  const date = new Date(props.report.generatedAt);
  if (Number.isNaN(date.getTime())) return props.report.generatedAt;
  return date.toLocaleString(props.locale === 'zh' ? 'zh-CN' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });
});

const copyState = ref<'idle' | 'copied' | 'failed'>('idle');
const copyLabel = computed(() => {
  if (copyState.value === 'copied') return t.value.copyCopied;
  if (copyState.value === 'failed') return t.value.copyFailed;
  return t.value.copyIdle;
});

function fallbackCopy(text: string): void {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(area);
  if (!ok) throw new Error('copy failed');
}

async function copyLink(): Promise<void> {
  if (!props.shareUrl) return;
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(props.shareUrl);
    else fallbackCopy(props.shareUrl);
    copyState.value = 'copied';
  } catch {
    try {
      fallbackCopy(props.shareUrl);
      copyState.value = 'copied';
    } catch {
      copyState.value = 'failed';
    }
  }
  window.setTimeout(() => (copyState.value = 'idle'), 2200);
}

function downloadJson(): void {
  const blob = new Blob([JSON.stringify(props.report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `webrtc-diag-report-${props.report.generatedAt.replace(/[:.]/g, '-')}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printReport(): void {
  window.print();
}

function evidenceEntries(finding: Finding): Array<[string, string | number | boolean | null]> {
  return Object.entries(finding.evidence);
}

function formatEvidence(value: string | number | boolean | null): string {
  if (value === null || value === undefined) return '—';
  // Raw evidence values are shown verbatim (`true` / `false` included) so the
  // report reads the same in every language and matches the JSON export.
  return String(value);
}
</script>

<template>
  <article class="report" :aria-label="t.aria">
    <header class="report-head">
      <div>
        <p class="eyebrow">{{ t.eyebrow }}</p>
        <h2>{{ t.onPlatform(report.environment.browser, report.environment.platform) }}</h2>
        <p class="meta">
          {{ t.generated(formattedDate, report.tool.name, report.tool.version) }} ·
          {{ report.environment.secureContext ? t.secureContext : t.notSecureContext }}
        </p>
        <p v-if="report.locale !== props.locale" class="lang-note">{{ t.reportLanguageNote(report.locale) }}</p>
      </div>
      <div class="report-actions no-print">
        <button v-if="shareUrl" class="btn btn-primary btn-small" type="button" @click="copyLink">
          {{ copyLabel }}
        </button>
        <button class="btn btn-ghost btn-small" type="button" @click="downloadJson">{{ t.downloadJson }}</button>
        <button class="btn btn-ghost btn-small" type="button" @click="printReport">{{ t.printPdf }}</button>
      </div>
    </header>

    <section class="summary" :aria-label="t.summaryAria">
      <span v-for="item in summaryItems" :key="item.status" class="chip" :class="'chip-' + item.status">
        <strong>{{ item.count }}</strong> {{ item.label }}
      </span>
    </section>

    <dl class="inputs">
      <div>
        <dt>STUN</dt>
        <dd>{{ report.inputs.stun.length ? report.inputs.stun.join(', ') : t.none }}</dd>
      </div>
      <div v-if="report.inputs.turn.length">
        <dt>TURN</dt>
        <dd>
          <span v-for="(entry, index) in report.inputs.turn" :key="index" class="turn-entry">
            {{ entry.urls }} <em class="cred">{{ t.credentials(entry.credential) }}</em>
          </span>
        </dd>
      </div>
    </dl>

    <section v-for="group in groups" :key="group.group" class="finding-group">
      <h3>
        {{ group.label }} <span class="count">{{ group.items.length }}</span>
      </h3>
      <article
        v-for="finding in group.items"
        :key="finding.id"
        class="finding"
        :class="'status-' + finding.status"
      >
        <div class="finding-head">
          <span class="badge" :class="'badge-' + finding.status">
            <span class="badge-dot" aria-hidden="true"></span>{{ t.statuses[finding.status] }}
          </span>
          <h4>{{ finding.title }}</h4>
        </div>
        <p class="conclusion">{{ finding.conclusion }}</p>
        <p v-if="finding.advice" class="advice"><strong>{{ t.whatToTry }}</strong> {{ finding.advice }}</p>
        <details v-if="evidenceEntries(finding).length" class="evidence">
          <summary>{{ t.evidence }}</summary>
          <dl>
            <template v-for="[key, value] in evidenceEntries(finding)" :key="key">
              <dt>{{ key }}</dt>
              <dd>{{ formatEvidence(value) }}</dd>
            </template>
          </dl>
        </details>
      </article>
    </section>

    <footer class="report-foot">{{ t.footer }}</footer>
  </article>
</template>

<style scoped>
.report {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  overflow: hidden;
}

.report-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px;
  border-bottom: 1px solid var(--border);
}

.eyebrow {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 6px;
}

h2 {
  font-size: 22px;
}

.meta {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--muted);
}

.lang-note {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--muted);
  font-style: italic;
}

.report-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-content: flex-start;
}

.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 14px 24px;
  border-bottom: 1px solid var(--border);
  background: var(--surface-2);
}

.chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-size: 13px;
  font-weight: 500;
  padding: 4px 11px;
  border-radius: 999px;
}

.chip strong {
  font-size: 14px;
  font-weight: 700;
}

.chip-fail {
  background: var(--fail-bg);
  color: var(--fail);
}

.chip-warn {
  background: var(--warn-bg);
  color: var(--warn);
}

.chip-pass {
  background: var(--pass-bg);
  color: var(--pass);
}

.chip-info {
  background: var(--info-bg);
  color: var(--info);
}

.chip-skip {
  background: var(--skip-bg);
  color: var(--skip);
}

.inputs {
  margin: 0;
  padding: 13px 24px;
  display: grid;
  gap: 6px;
  border-bottom: 1px solid var(--border);
  font-size: 13px;
}

.inputs > div {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.inputs dt {
  color: var(--muted);
  font-weight: 600;
  min-width: 44px;
}

.inputs dd {
  margin: 0;
  font-family: var(--mono);
  font-size: 12.5px;
  word-break: break-all;
}

.turn-entry {
  margin-right: 10px;
}

.cred {
  font-style: normal;
  font-family: var(--sans);
  font-size: 12px;
  color: var(--muted);
}

.finding-group {
  padding: 18px 24px 6px;
}

.finding-group + .finding-group {
  border-top: 1px solid var(--border);
}

.finding-group h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 10px;
}

.finding-group h3 .count {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 7px;
}

.finding {
  border: 1px solid var(--border);
  border-left: 4px solid var(--border-strong);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 10px;
  background: var(--surface);
  break-inside: avoid;
}

.finding.status-fail {
  border-left-color: var(--fail);
}

.finding.status-warn {
  border-left-color: var(--warn);
}

.finding.status-pass {
  border-left-color: var(--pass);
}

.finding.status-info {
  border-left-color: var(--info);
}

.finding-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 999px;
}

.badge-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.badge-pass {
  background: var(--pass-bg);
  color: var(--pass);
}

.badge-warn {
  background: var(--warn-bg);
  color: var(--warn);
}

.badge-fail {
  background: var(--fail-bg);
  color: var(--fail);
}

.badge-info {
  background: var(--info-bg);
  color: var(--info);
}

.badge-skip {
  background: var(--skip-bg);
  color: var(--skip);
}

h4 {
  font-size: 15.5px;
}

.conclusion {
  font-size: 14.5px;
}

.advice {
  margin-top: 8px;
  font-size: 14px;
  color: var(--muted);
  background: var(--surface-2);
  border-radius: 6px;
  padding: 8px 10px;
}

.advice strong {
  color: var(--text);
}

.evidence {
  margin-top: 8px;
  font-size: 13px;
}

.evidence summary {
  cursor: pointer;
  color: var(--muted);
  font-weight: 600;
  font-size: 13px;
  width: fit-content;
}

.evidence summary:hover {
  color: var(--text);
}

.evidence dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 14px;
  margin: 8px 0 2px;
  padding: 10px 12px;
  background: var(--surface-2);
  border-radius: 6px;
  font-size: 12.5px;
}

.evidence dt {
  color: var(--muted);
  font-family: var(--mono);
}

.evidence dd {
  margin: 0;
  font-family: var(--mono);
  word-break: break-word;
}

.report-foot {
  padding: 16px 24px 20px;
  border-top: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--muted);
}

@media (max-width: 640px) {
  .report-head,
  .summary,
  .inputs,
  .finding-group,
  .report-foot {
    padding-left: 16px;
    padding-right: 16px;
  }
}

@media print {
  .report {
    border: none;
    border-radius: 0;
    box-shadow: none;
  }

  .finding {
    border-color: #cccccc;
    background: #ffffff;
  }

  .advice,
  .evidence dl,
  .summary {
    background: #f5f5f5;
  }

  .evidence[open] summary {
    margin-bottom: 4px;
  }
}
</style>
