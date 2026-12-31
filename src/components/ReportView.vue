<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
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
const SEVERITY: Record<FindingStatus, number> = { fail: 0, warn: 1, info: 2, pass: 3, skip: 4 };

const STATUS_PATHS: Record<FindingStatus, string> = {
  pass: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.3l2.8 2.8 5.4-5.6"/>',
  warn: '<path d="M12 4.5 21 19H3z"/><path d="M12 10.5v3.5"/><circle cx="12" cy="16.4" r=".5"/>',
  fail: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="8" r=".5"/>',
  skip: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/>',
};

const filter = ref<'all' | FindingStatus>('all');

const summaryItems = computed(() =>
  SUMMARY_ORDER.map((status) => {
    const count = props.report.summary[status];
    return {
      status,
      label: count === 1 ? t.value.summaryLabels[status][0] : t.value.summaryLabels[status][1],
      count,
    };
  }).filter((item) => item.count > 0),
);

const totalChecks = computed(() => props.report.checks.length);

const groups = computed(() => {
  const check = (item: Finding) => filter.value === 'all' || item.status === filter.value;
  return GROUP_ORDER.map((group) => ({
    group,
    label: t.value.groups[group],
    items: props.report.checks
      .filter((item) => item.group === group && check(item))
      .slice()
      .sort((a, b) => SEVERITY[a.status] - SEVERITY[b.status]),
  })).filter((entry) => entry.items.length > 0);
});

function toggleFilter(status: FindingStatus): void {
  filter.value = filter.value === status ? 'all' : status;
}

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

function splitUrls(urls: string): string[] {
  return urls.split(/\s+/).filter(Boolean);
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

// Printing must never inherit an active visual filter.
function resetFilterBeforePrint(): void {
  filter.value = 'all';
}

onMounted(() => window.addEventListener('beforeprint', resetFilterBeforePrint));
onBeforeUnmount(() => window.removeEventListener('beforeprint', resetFilterBeforePrint));
</script>

<template>
  <article class="report" :aria-label="t.aria">
    <header class="report-head">
      <div class="head-main">
        <p class="eyebrow">{{ t.eyebrow }}</p>
        <h2>{{ t.onPlatform(report.environment.browser, report.environment.platform) }}</h2>
        <p class="meta">
          <span>{{ t.generated(formattedDate, report.tool.name, report.tool.version) }}</span>
          <span class="meta-dot" aria-hidden="true">·</span>
          <span :class="report.environment.secureContext ? 'meta-ok' : 'meta-warn'">
            {{ report.environment.secureContext ? t.secureContext : t.notSecureContext }}
          </span>
        </p>
        <p v-if="report.locale !== props.locale" class="lang-note">{{ t.reportLanguageNote(report.locale) }}</p>
      </div>
      <div class="report-actions no-print">
        <button v-if="shareUrl" class="btn btn-primary btn-small" type="button" @click="copyLink">
          <svg v-if="copyState === 'copied'" class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
          <svg v-else class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
            <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
          </svg>
          {{ copyLabel }}
        </button>
        <button class="btn btn-ghost btn-small" type="button" :title="t.downloadJson" @click="downloadJson">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
          </svg>
          {{ t.downloadJson }}
        </button>
        <button class="btn btn-ghost btn-small" type="button" :title="t.printPdf" @click="printReport">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
            <rect x="7" y="14" width="10" height="6" rx="1" />
          </svg>
          {{ t.printPdf }}
        </button>
      </div>
    </header>

    <section class="summary" :aria-label="t.summaryAria">
      <div class="dist-bar" aria-hidden="true">
        <span
          v-for="item in summaryItems"
          :key="item.status"
          :class="'seg-' + item.status"
          :style="{ flexGrow: item.count }"
        ></span>
      </div>
      <div class="filters" role="group" :aria-label="t.filterAria">
        <button
          class="filter f-all"
          :class="{ active: filter === 'all' }"
          type="button"
          :aria-pressed="filter === 'all'"
          @click="filter = 'all'"
        >
          <span class="filter-label">{{ t.filterAll }}</span>
          <span class="filter-count">{{ totalChecks }}</span>
        </button>
        <button
          v-for="item in summaryItems"
          :key="item.status"
          class="filter"
          :class="['f-' + item.status, { active: filter === item.status }]"
          type="button"
          :aria-pressed="filter === item.status"
          @click="toggleFilter(item.status)"
        >
          <span class="filter-dot" aria-hidden="true"></span>
          <span class="filter-count">{{ item.count }}</span>
          <span class="filter-label">{{ item.label }}</span>
        </button>
      </div>
    </section>

    <dl class="inputs">
      <div>
        <dt>STUN</dt>
        <dd>
          <template v-if="report.inputs.stun.length">
            <code v-for="server in report.inputs.stun" :key="server" class="input-chip">{{ server }}</code>
          </template>
          <span v-else class="input-none">{{ t.none }}</span>
        </dd>
      </div>
      <div v-if="report.inputs.turn.length">
        <dt>TURN</dt>
        <dd>
          <span v-for="(entry, index) in report.inputs.turn" :key="index" class="turn-entry">
            <code v-for="url in splitUrls(entry.urls)" :key="url" class="input-chip">{{ url }}</code>
            <em class="cred">{{ t.credentials(entry.credential) }}</em>
          </span>
        </dd>
      </div>
    </dl>

    <p v-if="!groups.length" class="no-matches">{{ t.noMatches }}</p>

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
        <svg
          class="finding-icon"
          viewBox="0 0 24 24"
          aria-hidden="true"
          v-html="STATUS_PATHS[finding.status]"
        ></svg>
        <div class="finding-body">
          <div class="finding-head">
            <h4>{{ finding.title }}</h4>
            <span class="badge" :class="'badge-' + finding.status">{{ t.statuses[finding.status] }}</span>
          </div>
          <p class="conclusion">{{ finding.conclusion }}</p>
          <p v-if="finding.advice" class="advice">
            <span class="advice-label">{{ t.nextStep }}</span>
            {{ finding.advice }}
          </p>
          <details v-if="evidenceEntries(finding).length" class="evidence">
            <summary>
              <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
              {{ t.evidence }}
              <span class="ev-count">{{ evidenceEntries(finding).length }}</span>
            </summary>
            <dl>
              <template v-for="[key, value] in evidenceEntries(finding)" :key="key">
                <dt>{{ key }}</dt>
                <dd>{{ formatEvidence(value) }}</dd>
              </template>
            </dl>
          </details>
        </div>
      </article>
    </section>

    <footer class="report-foot">{{ t.footer }}</footer>
  </article>
</template>

<style scoped>
.report {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
  overflow: hidden;
  scroll-margin-top: 74px;
}

.report-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 14px 20px;
  padding: 22px 24px 20px;
}

.eyebrow {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
  margin-bottom: 6px;
}

h2 {
  font-size: clamp(20px, 2.4vw, 24px);
  letter-spacing: -0.02em;
}

.meta {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: var(--muted);
}

.meta-dot {
  opacity: 0.6;
}

.meta-ok::before,
.meta-warn::before {
  content: '';
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: 1.5px;
  background: var(--pass);
}

.meta-warn::before {
  background: var(--warn);
}

.lang-note {
  margin-top: 5px;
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

/* summary + filter bar */

.summary {
  padding: 0 24px 16px;
}

.dist-bar {
  display: flex;
  gap: 2px;
  height: 6px;
  border-radius: 999px;
  overflow: hidden;
  margin-bottom: 14px;
  background: var(--surface-3);
}

.dist-bar span {
  flex-basis: 0;
  min-width: 6px;
  border-radius: 999px;
}

.seg-fail {
  background: var(--fail);
}

.seg-warn {
  background: var(--warn);
}

.seg-pass {
  background: var(--pass);
}

.seg-info {
  background: var(--info);
}

.seg-skip {
  background: var(--skip);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.filter {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: inherit;
  font-size: 13px;
  font-weight: 550;
  color: var(--muted);
  background: var(--surface-2);
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 5px 11px;
  cursor: pointer;
  transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.filter:hover {
  border-color: var(--border-strong);
  color: var(--text);
}

.filter-count {
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  background: color-mix(in srgb, var(--text) 8%, transparent);
  border-radius: 999px;
  padding: 0 6px;
  min-width: 20px;
  text-align: center;
}

.filter-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
}

.filter.f-fail .filter-dot {
  color: var(--fail);
}

.filter.f-warn .filter-dot {
  color: var(--warn);
}

.filter.f-pass .filter-dot {
  color: var(--pass);
}

.filter.f-info .filter-dot {
  color: var(--info);
}

.filter.f-skip .filter-dot {
  color: var(--skip);
}

.filter.f-fail.active {
  background: var(--fail-bg);
  color: var(--fail);
  border-color: color-mix(in srgb, var(--fail) 35%, transparent);
}

.filter.f-warn.active {
  background: var(--warn-bg);
  color: var(--warn);
  border-color: color-mix(in srgb, var(--warn) 35%, transparent);
}

.filter.f-pass.active {
  background: var(--pass-bg);
  color: var(--pass);
  border-color: color-mix(in srgb, var(--pass) 35%, transparent);
}

.filter.f-info.active {
  background: var(--info-bg);
  color: var(--info);
  border-color: color-mix(in srgb, var(--info) 35%, transparent);
}

.filter.f-skip.active {
  background: var(--skip-bg);
  color: var(--skip);
  border-color: color-mix(in srgb, var(--skip) 35%, transparent);
}

.filter.active {
  font-weight: 650;
}

.filter.active .filter-count {
  background: color-mix(in srgb, currentColor 16%, transparent);
}

.filter.f-all.active {
  background: var(--accent-soft);
  color: var(--accent);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
}

/* inputs */

.inputs {
  margin: 0;
  padding: 12px 24px;
  display: grid;
  gap: 8px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  background: var(--surface-2);
  font-size: 12.5px;
}

.inputs > div {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.inputs dt {
  color: var(--muted);
  font-weight: 700;
  font-size: 11px;
  letter-spacing: 0.06em;
  min-width: 40px;
}

.inputs dd {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.input-chip {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 1px 7px;
  font-size: 12px;
  word-break: break-all;
}

.input-none {
  color: var(--muted);
}

.turn-entry {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-right: 8px;
}

.cred {
  font-style: normal;
  font-family: var(--sans);
  font-size: 11.5px;
  color: var(--muted);
}

.no-matches {
  padding: 28px 24px;
  color: var(--muted);
  font-size: 14px;
}

/* groups + findings */

.finding-group {
  padding: 18px 24px 8px;
}

.finding-group + .finding-group {
  border-top: 1px solid var(--border);
}

.finding-group h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 10px;
}

.finding-group h3 .count {
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 7px;
}

.finding {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 11px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 12px 14px 12px 13px;
  margin-bottom: 8px;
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

.finding.status-skip {
  border-left-color: var(--skip);
}

.finding-icon {
  width: 19px;
  height: 19px;
  margin-top: 1px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.9;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.status-fail .finding-icon {
  color: var(--fail);
}

.status-warn .finding-icon {
  color: var(--warn);
}

.status-pass .finding-icon {
  color: var(--pass);
}

.status-info .finding-icon {
  color: var(--info);
}

.status-skip .finding-icon {
  color: var(--skip);
}

.finding-body {
  min-width: 0;
}

.finding-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  margin-bottom: 5px;
}

h4 {
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.badge {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  padding: 2px 7px;
  border-radius: 999px;
  white-space: nowrap;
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

.conclusion {
  font-size: 14px;
  line-height: 1.55;
}

.advice {
  margin-top: 8px;
  font-size: 13.5px;
  line-height: 1.55;
  color: var(--text);
  background: var(--surface-2);
  border-radius: 7px;
  padding: 8px 11px;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px;
  align-items: baseline;
}

.advice-label {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--accent);
  white-space: nowrap;
}

.evidence {
  margin-top: 8px;
  font-size: 13px;
}

.evidence summary {
  cursor: pointer;
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-weight: 600;
  font-size: 12.5px;
  user-select: none;
}

.evidence summary::-webkit-details-marker {
  display: none;
}

.evidence summary:hover {
  color: var(--text);
}

.evidence .chev {
  width: 13px;
  height: 13px;
  stroke: currentColor;
  fill: none;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform 0.15s ease;
}

.evidence[open] .chev {
  transform: rotate(90deg);
}

.ev-count {
  font-size: 11px;
  font-weight: 650;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 0 6px;
}

.evidence dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 14px;
  margin: 7px 0 2px;
  padding: 10px 12px;
  background: var(--surface-2);
  border-radius: 7px;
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
  padding: 14px 24px 18px;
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

  .report-actions {
    width: 100%;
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
  .inputs {
    background: #f5f5f5;
  }

  .evidence[open] summary {
    margin-bottom: 4px;
  }

  .summary {
    padding-bottom: 8px;
  }

  .filters {
    display: none;
  }
}
</style>
