<script setup lang="ts">
import { computed, ref } from 'vue';
import { uiStrings } from '../i18n/ui';
import { compareReports, type CompareTone } from '../lib/compare/compare';
import { parsePeerReport, type PeerImportFailure } from '../lib/compare/import';
import type { CheckGroup, Locale, ReportDocument } from '../lib/normalize/types';

const props = defineProps<{
  baseReport: ReportDocument;
  locale: Locale;
}>();

const t = computed(() => uiStrings(props.locale));
const c = computed(() => t.value.compare);
const reportT = computed(() => t.value.report);

type ErrorKey = PeerImportFailure | 'file-too-large' | 'file-read-error';

const inputText = ref('');
const peer = ref<{ report: ReportDocument; source: 'json' | 'link' } | null>(null);
const errorKey = ref<ErrorKey | null>(null);
const onlyDiff = ref(true);

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const GROUP_ORDER: CheckGroup[] = ['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media'];

const errorText = computed(() => (errorKey.value ? c.value.errors[errorKey.value] : null));
const comparison = computed(() => (peer.value ? compareReports(props.baseReport, peer.value.report) : null));

const visibleRows = computed(() => {
  if (!comparison.value) return [];
  return onlyDiff.value
    ? comparison.value.rows.filter((row) => row.tone !== 'same')
    : comparison.value.rows;
});

const visibleGroups = computed(() =>
  GROUP_ORDER.map((group) => ({
    group,
    label: reportT.value.groups[group],
    rows: visibleRows.value.filter((row) => row.group === group),
  })).filter((entry) => entry.rows.length > 0),
);

const summaryChips = computed(() => {
  const cmp = comparison.value;
  if (!cmp) return [];
  const s = cmp.summary;
  const entries: Array<{ tone: CompareTone; label: string; count: number }> = [
    { tone: 'worse', label: c.value.summaryLabels.worse, count: s.worse },
    { tone: 'better', label: c.value.summaryLabels.better, count: s.better },
    { tone: 'changed', label: c.value.summaryLabels.changed, count: s.changed },
    { tone: 'only-a', label: c.value.summaryLabels.onlyA, count: s.onlyA },
    { tone: 'only-b', label: c.value.summaryLabels.onlyB, count: s.onlyB },
    { tone: 'same', label: c.value.summaryLabels.same, count: s.same },
  ];
  return entries.filter((entry) => entry.count > 0);
});

function applyText(text: string): void {
  const result = parsePeerReport(text);
  if (!result.ok) {
    peer.value = null;
    errorKey.value = result.reason;
    return;
  }
  errorKey.value = null;
  peer.value = { report: result.report, source: result.source };
}

function runCompare(): void {
  applyText(inputText.value);
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) {
    peer.value = null;
    errorKey.value = 'file-too-large';
    return;
  }
  try {
    const text = await file.text();
    applyText(text);
  } catch {
    peer.value = null;
    errorKey.value = 'file-read-error';
  }
}

function clearImport(): void {
  inputText.value = '';
  peer.value = null;
  errorKey.value = null;
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(props.locale === 'zh' ? 'zh-CN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return String(value);
}
</script>

<template>
  <section class="compare no-print" :aria-label="c.title">
    <header class="compare-head">
      <h3>{{ c.title }}</h3>
      <p class="compare-intro">{{ c.intro }}</p>
    </header>

    <div class="import-row">
      <label class="btn btn-ghost btn-small file-btn">
        {{ c.fileButton }}
        <input class="file-input" type="file" accept=".json,application/json" @change="onFileChange" />
      </label>
      <span class="or">{{ c.orPaste }}</span>
    </div>

    <textarea
      v-model="inputText"
      class="mono paste"
      rows="3"
      spellcheck="false"
      autocomplete="off"
      :aria-label="c.importLabel"
      :placeholder="c.pastePlaceholder"
    ></textarea>

    <div class="compare-actions">
      <button class="btn btn-primary btn-small" type="button" @click="runCompare">{{ c.compareButton }}</button>
      <button v-if="peer || inputText" class="btn btn-ghost btn-small" type="button" @click="clearImport">
        {{ c.clearButton }}
      </button>
      <span class="privacy">{{ c.privacyNote }}</span>
    </div>

    <p v-if="errorText" class="notice notice-error" role="alert">{{ errorText }}</p>

    <template v-if="comparison && peer">
      <div class="meta-grid">
        <div class="meta-card">
          <p class="meta-label">{{ c.baseLabel }}</p>
          <p class="meta-line">
            <span>{{ c.browserLabel }}</span> {{ comparison.a.browser }} · {{ comparison.a.platform }}
          </p>
          <p class="meta-line"><span>{{ c.timeLabel }}</span> {{ formatDate(comparison.a.generatedAt) }}</p>
          <p class="meta-line">
            <span>{{ c.stunLabel }}</span>
            <code>{{ comparison.a.stun.length ? comparison.a.stun.join(', ') : c.none }}</code>
          </p>
          <p class="meta-line">
            <span>{{ c.turnLabel }}</span>
            <code>{{ comparison.a.turn.length ? comparison.a.turn.join(' ') : c.none }}</code>
          </p>
        </div>

        <div class="meta-card">
          <p class="meta-label">
            {{ c.peerLabel }} <span class="chip chip-plain">{{ c.importedFrom(peer.source) }}</span>
          </p>
          <p class="meta-line">
            <span>{{ c.browserLabel }}</span> {{ comparison.b.browser }} · {{ comparison.b.platform }}
            <span class="diff-chip" :class="{ differs: comparison.environmentDiffers }">
              {{ comparison.environmentDiffers ? c.different : c.same }}
            </span>
          </p>
          <p class="meta-line"><span>{{ c.timeLabel }}</span> {{ formatDate(comparison.b.generatedAt) }}</p>
          <p class="meta-line">
            <span>{{ c.stunLabel }}</span>
            <code>{{ comparison.b.stun.length ? comparison.b.stun.join(', ') : c.none }}</code>
          </p>
          <p class="meta-line">
            <span>{{ c.turnLabel }}</span>
            <code>{{ comparison.b.turn.length ? comparison.b.turn.join(' ') : c.none }}</code>
            <span class="diff-chip" :class="{ differs: comparison.inputsDiffer }">
              {{ comparison.inputsDiffer ? c.different : c.same }}
            </span>
          </p>
          <p v-if="comparison.b.locale !== props.locale" class="lang-note">{{ c.languageNote(comparison.b.locale) }}</p>
        </div>
      </div>

      <p class="headline" :class="{ ok: comparison.differing === 0 }">
        {{ comparison.differing === 0 ? c.allSame : c.headline(comparison.differing, comparison.rows.length) }}
      </p>

      <div class="summary-chips">
        <span v-for="chip in summaryChips" :key="chip.tone" class="chip" :class="'tone-chip-' + chip.tone">
          <strong>{{ chip.count }}</strong> {{ chip.label }}
        </span>
      </div>

      <label v-if="comparison.differing > 0 && comparison.summary.same > 0" class="diff-toggle">
        <input v-model="onlyDiff" type="checkbox" />
        <span>{{ c.onlyDiff }}</span>
      </label>

      <div v-if="visibleGroups.length" class="compare-groups">
        <section v-for="group in visibleGroups" :key="group.group" class="compare-group">
          <h4 class="group-title">
            {{ group.label }} <span class="count">{{ group.rows.length }}</span>
          </h4>
          <article v-for="row in group.rows" :key="row.key" class="compare-row" :class="'row-' + row.tone">
            <div class="row-head">
              <span class="status-pair">
                <span class="side-tag">{{ c.baseLabel }}</span>
                <span class="badge" :class="row.statusA ? 'badge-' + row.statusA : 'badge-none'">
                  {{ row.statusA ? reportT.statuses[row.statusA] : '—' }}
                </span>
                <span class="arrow" aria-hidden="true">→</span>
                <span class="side-tag">{{ c.peerLabel }}</span>
                <span class="badge" :class="row.statusB ? 'badge-' + row.statusB : 'badge-none'">
                  {{ row.statusB ? reportT.statuses[row.statusB] : '—' }}
                </span>
              </span>
              <span class="tone-chip" :class="'tone-chip-' + row.tone">{{ c.toneLabels[row.tone] }}</span>
            </div>
            <h5>{{ row.title }}</h5>
            <p v-if="row.a && row.b && row.a.title !== row.b.title" class="peer-title">
              {{ c.peerLabel }}: {{ row.b.title }}
            </p>
            <p v-if="row.a && row.b && row.a.conclusion !== row.b.conclusion" class="conclusion-pair">
              <span><em>{{ c.baseLabel }}</em> {{ row.a.conclusion }}</span>
              <span><em>{{ c.peerLabel }}</em> {{ row.b.conclusion }}</span>
            </p>
            <div v-if="row.evidence.length" class="ev-diff">
              <p class="ev-title">{{ c.evidenceChanges }}</p>
              <dl>
                <template v-for="change in row.evidence" :key="change.key">
                  <dt>{{ change.key }}</dt>
                  <dd>
                    <span class="ev-a">{{ formatValue(change.a) }}</span>
                    <span class="arrow" aria-hidden="true">→</span>
                    <span class="ev-b">{{ formatValue(change.b) }}</span>
                  </dd>
                </template>
              </dl>
            </div>
          </article>
        </section>
      </div>

      <div class="result-actions">
        <button class="btn btn-ghost btn-small" type="button" @click="clearImport">{{ c.removeImported }}</button>
      </div>
    </template>
  </section>
</template>

<style scoped>
.compare {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  padding: 22px 24px;
  display: grid;
  gap: 12px;
}

.compare-head h3 {
  font-size: 18px;
}

.compare-intro {
  margin-top: 6px;
  font-size: 14px;
  color: var(--muted);
}

.import-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.file-btn {
  position: relative;
  overflow: hidden;
  cursor: pointer;
}

.file-input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.or {
  font-size: 13px;
  color: var(--muted);
}

.paste {
  width: 100%;
  min-height: 74px;
  resize: vertical;
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--text);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 9px 11px;
  outline: none;
}

.paste:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent);
}

.compare-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.privacy {
  font-size: 12.5px;
  color: var(--muted);
}

.notice {
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 13.5px;
}

.notice-error {
  background: var(--fail-bg);
  color: var(--fail);
  border: 1px solid color-mix(in srgb, var(--fail) 30%, transparent);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.meta-card {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface-2);
  padding: 12px 14px;
  display: grid;
  gap: 5px;
  align-content: start;
  font-size: 13px;
}

.meta-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--muted);
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px;
  word-break: break-word;
}

.meta-line > span:first-child {
  color: var(--muted);
  font-weight: 600;
  min-width: 64px;
}

.meta-line code {
  font-size: 12px;
  word-break: break-all;
}

.chip {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  font-size: 12.5px;
  font-weight: 600;
  padding: 3px 10px;
  border-radius: 999px;
}

.chip strong {
  font-weight: 700;
}

.chip-plain {
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--border);
  text-transform: none;
  letter-spacing: 0;
}

.diff-chip {
  font-size: 11.5px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--skip-bg);
  color: var(--skip);
}

.diff-chip.differs {
  background: var(--warn-bg);
  color: var(--warn);
}

.lang-note {
  font-size: 12px;
  color: var(--muted);
  font-style: italic;
}

.headline {
  font-size: 15px;
  font-weight: 600;
}

.headline.ok {
  color: var(--pass);
}

.summary-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tone-chip-worse {
  background: var(--fail-bg);
  color: var(--fail);
}

.tone-chip-better {
  background: var(--pass-bg);
  color: var(--pass);
}

.tone-chip-changed {
  background: var(--info-bg);
  color: var(--info);
}

.tone-chip-only-a,
.tone-chip-only-b {
  background: var(--warn-bg);
  color: var(--warn);
}

.tone-chip-same {
  background: var(--skip-bg);
  color: var(--skip);
}

.diff-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13.5px;
  color: var(--muted);
  cursor: pointer;
  width: fit-content;
}

.diff-toggle input {
  width: 15px;
  height: 15px;
  accent-color: var(--accent);
}

.compare-groups {
  display: grid;
  gap: 14px;
}

.group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 8px;
}

.group-title .count {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 7px;
}

.compare-row {
  border: 1px solid var(--border);
  border-left: 4px solid var(--border-strong);
  border-radius: 8px;
  padding: 11px 13px;
  margin-bottom: 8px;
}

.compare-row.row-worse {
  border-left-color: var(--fail);
}

.compare-row.row-better {
  border-left-color: var(--pass);
}

.compare-row.row-changed,
.compare-row.row-only-a,
.compare-row.row-only-b {
  border-left-color: var(--warn);
}

.row-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}

.status-pair {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.side-tag {
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
}

.arrow {
  color: var(--muted);
  font-size: 12px;
}

.badge {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: 999px;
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

.badge-skip,
.badge-none {
  background: var(--skip-bg);
  color: var(--skip);
}

.tone-chip {
  font-size: 11.5px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
}

.compare-row h5 {
  margin: 0;
  font-size: 14.5px;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.peer-title {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--muted);
}

.conclusion-pair {
  margin-top: 7px;
  display: grid;
  gap: 5px;
  font-size: 13.5px;
}

.conclusion-pair span {
  background: var(--surface-2);
  border-radius: 6px;
  padding: 6px 9px;
}

.conclusion-pair em {
  font-style: normal;
  font-weight: 600;
  color: var(--muted);
  margin-right: 6px;
}

.ev-diff {
  margin-top: 8px;
  font-size: 12.5px;
}

.ev-title {
  color: var(--muted);
  font-weight: 600;
  margin-bottom: 4px;
}

.ev-diff dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 12px;
  margin: 0;
  padding: 8px 10px;
  background: var(--surface-2);
  border-radius: 6px;
}

.ev-diff dt {
  font-family: var(--mono);
  color: var(--muted);
}

.ev-diff dd {
  margin: 0;
  font-family: var(--mono);
  word-break: break-word;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
}

.ev-a {
  color: var(--muted);
  text-decoration: line-through;
}

.ev-b {
  font-weight: 700;
}

.result-actions {
  display: flex;
  justify-content: flex-start;
}

@media (max-width: 720px) {
  .compare {
    padding: 18px 16px;
  }

  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
