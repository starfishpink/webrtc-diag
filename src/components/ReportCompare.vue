<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { uiStrings } from '../i18n/ui';
import { compareReports, type CompareTone } from '../lib/compare/compare';
import { buildCompareExport, buildCompareMarkdown, type CompareMarkdownLabels } from '../lib/compare/export';
import { parsePeerReport, shareHashOf, type PeerImportFailure } from '../lib/compare/import';
import type { CheckGroup, Locale, ReportDocument } from '../lib/normalize/types';
import { compareShareHash, stripPeerHash } from '../lib/report/share';

const props = defineProps<{
  baseReport: ReportDocument;
  locale: Locale;
  /** Share link of the base report, used to build a compare link when the peer came as a link. */
  shareUrl?: string;
  /** Peer report carried by an opened compare link, so the comparison renders right away. */
  initialPeer?: ReportDocument;
  /** Share payload of that peer, so the compare link can be rebuilt after a reload. */
  initialPeerHash?: string;
}>();

const t = computed(() => uiStrings(props.locale));
const c = computed(() => t.value.compare);
const reportT = computed(() => t.value.report);

type ErrorKey = PeerImportFailure | 'file-too-large' | 'file-read-error';
type CopyTarget = 'link' | 'markdown';

interface PeerState {
  report: ReportDocument;
  source: 'json' | 'link';
  /** Share payload when the peer arrived as a link (or compare link). */
  hash?: string;
}

const inputText = ref('');
const peer = ref<PeerState | null>(
  props.initialPeer
    ? {
        report: props.initialPeer,
        source: 'link',
        ...(props.initialPeerHash ? { hash: props.initialPeerHash } : {}),
      }
    : null,
);
const errorKey = ref<ErrorKey | null>(null);
const dragging = ref(false);
const fileInput = ref<HTMLInputElement | null>(null);
const copied = ref<CopyTarget | null>(null);
const copyFailed = ref(false);

/** `diff` hides rows that are identical; `all` shows everything. */
const mode = ref<'diff' | 'all'>('diff');
const toneFilter = ref<CompareTone | null>(null);
/** When true the imported report is shown on the left and drives A → B. */
const swapped = ref(false);

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const GROUP_ORDER: CheckGroup[] = ['env', 'ice', 'nat', 'turn', 'loopback', 'codec', 'media'];

const errorText = computed(() => (errorKey.value ? c.value.errors[errorKey.value] : null));
const comparison = computed(() => {
  if (!peer.value) return null;
  return swapped.value
    ? compareReports(peer.value.report, props.baseReport)
    : compareReports(props.baseReport, peer.value.report);
});

const leftLabel = computed(() => (swapped.value ? c.value.peerLabel : c.value.baseLabel));
const rightLabel = computed(() => (swapped.value ? c.value.baseLabel : c.value.peerLabel));
const onlyALabel = computed(() => (swapped.value ? c.value.summaryLabels.onlyB : c.value.summaryLabels.onlyA));
const onlyBLabel = computed(() => (swapped.value ? c.value.summaryLabels.onlyA : c.value.summaryLabels.onlyB));

function toneLabel(tone: CompareTone): string {
  if (tone === 'only-a') return onlyALabel.value;
  if (tone === 'only-b') return onlyBLabel.value;
  return c.value.toneLabels[tone];
}

const sides = computed(() => {
  const cmp = comparison.value;
  const loaded = peer.value;
  if (!cmp || !loaded) return null;
  const peerIsLeft = swapped.value;
  const note = loaded.report.locale !== props.locale ? c.value.languageNote(loaded.report.locale) : null;
  return [
    {
      key: 'a' as const,
      mark: 'side-a',
      label: leftLabel.value,
      meta: cmp.a,
      peer: peerIsLeft,
      source: peerIsLeft ? loaded.source : null,
      languageNote: peerIsLeft ? note : null,
    },
    {
      key: 'b' as const,
      mark: 'side-b',
      label: rightLabel.value,
      meta: cmp.b,
      peer: !peerIsLeft,
      source: !peerIsLeft ? loaded.source : null,
      languageNote: !peerIsLeft ? note : null,
    },
  ];
});

const visibleRows = computed(() => {
  if (!comparison.value) return [];
  return comparison.value.rows.filter((row) => {
    if (toneFilter.value) return row.tone === toneFilter.value;
    return mode.value === 'all' || row.tone !== 'same';
  });
});

const visibleGroups = computed(() =>
  GROUP_ORDER.map((group) => ({
    group,
    label: reportT.value.groups[group],
    rows: visibleRows.value.filter((row) => row.group === group),
  })).filter((entry) => entry.rows.length > 0),
);

const tiles = computed(() => {
  const cmp = comparison.value;
  if (!cmp) return [];
  const s = cmp.summary;
  const entries: Array<{ tone: CompareTone; label: string; count: number }> = [
    { tone: 'worse', label: c.value.summaryLabels.worse, count: s.worse },
    { tone: 'better', label: c.value.summaryLabels.better, count: s.better },
    { tone: 'changed', label: c.value.summaryLabels.changed, count: s.changed },
    { tone: 'only-a', label: onlyALabel.value, count: s.onlyA },
    { tone: 'only-b', label: onlyBLabel.value, count: s.onlyB },
    { tone: 'same', label: c.value.summaryLabels.same, count: s.same },
  ];
  return entries.filter((entry) => entry.count > 0);
});

/** Compare link: the base share link with the peer payload appended, when the peer came as a link. */
const compareUrl = computed(() => {
  const baseUrl = props.shareUrl;
  const peerHash = peer.value?.hash;
  if (!baseUrl || !peerHash) return null;
  const at = baseUrl.indexOf('#');
  if (at < 0) return null;
  const baseHash = stripPeerHash(baseUrl.slice(at + 1));
  if (!/^v=\d+&d=/.test(baseHash)) return null;
  return `${baseUrl.slice(0, at)}#${compareShareHash(baseHash, peerHash)}`;
});

// A parent may recompute the peer report (e.g. language change) or load another compare link.
watch(
  () => props.initialPeer,
  (next) => {
    if (!next) return;
    const hash = props.initialPeerHash;
    peer.value = { report: next, source: 'link', ...(hash ? { hash } : {}) };
    swapped.value = false;
    toneFilter.value = null;
  },
);

function applyText(text: string): void {
  const result = parsePeerReport(text, props.locale);
  if (!result.ok) {
    peer.value = null;
    errorKey.value = result.reason;
    return;
  }
  errorKey.value = null;
  const hash = result.source === 'link' ? shareHashOf(text) : null;
  peer.value = { report: result.report, source: result.source, ...(hash ? { hash } : {}) };
  swapped.value = false;
  mode.value = 'diff';
  toneFilter.value = null;
}

function runCompare(): void {
  if (!inputText.value.trim()) {
    errorKey.value = 'empty';
    return;
  }
  applyText(inputText.value);
}

function onPaste(): void {
  // Let the textarea receive the pasted content before parsing it.
  window.setTimeout(() => {
    if (inputText.value.trim()) applyText(inputText.value);
  }, 0);
}

function openFilePicker(): void {
  fileInput.value?.click();
}

async function handleFile(file: File): Promise<void> {
  if (file.size > MAX_FILE_BYTES) {
    peer.value = null;
    errorKey.value = 'file-too-large';
    return;
  }
  try {
    const text = await file.text();
    inputText.value = '';
    applyText(text);
  } catch {
    peer.value = null;
    errorKey.value = 'file-read-error';
  }
}

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) await handleFile(file);
}

async function onDrop(event: DragEvent): Promise<void> {
  dragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) await handleFile(file);
}

function clearImport(): void {
  inputText.value = '';
  peer.value = null;
  errorKey.value = null;
  toneFilter.value = null;
  mode.value = 'diff';
  swapped.value = false;
  copied.value = null;
  copyFailed.value = false;
}

function selectTone(tone: CompareTone): void {
  toneFilter.value = toneFilter.value === tone ? null : tone;
  if (toneFilter.value === 'same') mode.value = 'all';
}

function setMode(next: 'diff' | 'all'): void {
  mode.value = next;
  toneFilter.value = null;
}

function toggleSwap(): void {
  swapped.value = !swapped.value;
  toneFilter.value = null;
}

let copyTimer = 0;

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

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(text);
    else fallbackCopy(text);
    return true;
  } catch {
    try {
      fallbackCopy(text);
      return true;
    } catch {
      return false;
    }
  }
}

function flashCopy(target: CopyTarget, ok: boolean): void {
  copied.value = ok ? target : null;
  copyFailed.value = !ok;
  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => {
    copied.value = null;
    copyFailed.value = false;
  }, 2200);
}

async function copyCompareLink(): Promise<void> {
  if (!compareUrl.value) return;
  flashCopy('link', await copyText(compareUrl.value));
}

function markdownLabels(): CompareMarkdownLabels {
  const cmp = c.value;
  return {
    title: cmp.title,
    base: leftLabel.value,
    peer: rightLabel.value,
    browser: cmp.browserLabel,
    generated: cmp.timeLabel,
    stun: cmp.stunLabel,
    turn: cmp.turnLabel,
    none: cmp.none,
    same: cmp.same,
    different: cmp.different,
    check: cmp.checkColumn,
    change: cmp.changeColumn,
    evidenceChanges: cmp.evidenceChanges,
    summaryLine: cmp.summaryLine,
    allSame: cmp.allSame,
    summary: { ...cmp.summaryLabels, onlyA: onlyALabel.value, onlyB: onlyBLabel.value },
    tone: {
      worse: cmp.toneLabels.worse,
      better: cmp.toneLabels.better,
      changed: cmp.toneLabels.changed,
      same: cmp.toneLabels.same,
      'only-a': onlyALabel.value,
      'only-b': onlyBLabel.value,
    },
    groups: reportT.value.groups,
    statuses: reportT.value.statuses,
  };
}

async function copyMarkdown(): Promise<void> {
  if (!comparison.value) return;
  flashCopy('markdown', await copyText(buildCompareMarkdown(comparison.value, markdownLabels())));
}

function downloadCompareJson(): void {
  if (!comparison.value) return;
  const doc = buildCompareExport(comparison.value, props.locale, new Date().toISOString());
  const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `webrtc-diag-compare-${doc.exportedAt.replace(/[:.]/g, '-')}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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

onBeforeUnmount(() => window.clearTimeout(copyTimer));
</script>

<template>
  <section class="compare no-print" :aria-label="c.title">
    <header class="compare-head">
      <h3>{{ c.title }}</h3>
      <button v-if="peer" class="btn btn-ghost btn-small" type="button" @click="clearImport">
        {{ c.removeImported }}
      </button>
    </header>

    <!-- Import: dropzone + paste, shown until a peer report is loaded -->
    <template v-if="!peer">
      <div
        class="dropzone"
        :class="{ dragging, error: !!errorText }"
        role="button"
        tabindex="0"
        :aria-label="c.fileButton"
        @click="openFilePicker"
        @keydown.enter.prevent="openFilePicker"
        @keydown.space.prevent="openFilePicker"
        @dragover.prevent="dragging = true"
        @dragenter.prevent="dragging = true"
        @dragleave.prevent="dragging = false"
        @drop.prevent="onDrop"
      >
        <span class="drop-icon" aria-hidden="true">
          <svg class="icon" viewBox="0 0 24 24">
            <path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5" />
            <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
          </svg>
        </span>
        <span class="drop-copy">
          <strong>{{ dragging ? c.dropActive : c.dropTitle }}</strong>
          <small>{{ c.dropSub }}</small>
        </span>
        <span class="btn btn-ghost btn-small drop-btn">{{ c.fileButton }}</span>
        <input
          ref="fileInput"
          class="sr-only"
          type="file"
          accept=".json,application/json"
          tabindex="-1"
          @click.stop
          @change="onFileChange"
        />
      </div>

      <div class="paste-row">
        <textarea
          v-model="inputText"
          class="mono paste"
          rows="2"
          spellcheck="false"
          autocomplete="off"
          :aria-label="c.pasteLabel"
          :placeholder="c.pastePlaceholder"
          @paste="onPaste"
        ></textarea>
        <div class="paste-actions">
          <button class="btn btn-primary btn-small" type="button" :disabled="!inputText.trim()" @click="runCompare">
            {{ c.compareButton }}
          </button>
          <button v-if="inputText" class="btn btn-ghost btn-small" type="button" @click="clearImport">
            {{ c.clearButton }}
          </button>
        </div>
      </div>
    </template>

    <p v-if="errorText" class="notice notice-error" role="alert">
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5v5.5" />
        <circle cx="12" cy="16.2" r=".5" />
      </svg>
      {{ errorText }}
    </p>

    <template v-if="comparison && peer">
      <div class="result-head">
        <p class="verdict" :class="{ ok: comparison.differing === 0 }">
          <svg v-if="comparison.differing === 0" class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" />
            <path d="M8 12.3l2.8 2.8 5.4-5.6" />
          </svg>
          {{ comparison.differing === 0 ? c.allSame : c.summaryLine(comparison.differing, comparison.rows.length) }}
        </p>
        <div class="result-actions no-print">
          <button class="btn btn-ghost btn-small" type="button" :aria-pressed="swapped" @click="toggleSwap">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 7h11m0 0-3-3m3 3-3 3" />
              <path d="M17 17H6m0 0 3-3m-3 3 3 3" />
            </svg>
            {{ c.swapSides }}
          </button>
          <button v-if="compareUrl" class="btn btn-ghost btn-small" type="button" @click="copyCompareLink">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
              <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
            </svg>
            {{ copied === 'link' ? c.copiedLink : c.copyCompareLink }}
          </button>
          <button class="btn btn-ghost btn-small" type="button" @click="downloadCompareJson">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v10m0 0-4-4m4 4 4-4" />
              <path d="M5 19h14" />
            </svg>
            {{ c.downloadJson }}
          </button>
          <button class="btn btn-ghost btn-small" type="button" @click="copyMarkdown">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="8" y="8" width="11" height="12" rx="2" />
              <path d="M5 16V6a2 2 0 0 1 2-2h9" />
            </svg>
            {{ copied === 'markdown' ? c.copiedMarkdown : c.copyMarkdown }}
          </button>
        </div>
      </div>
      <p v-if="copyFailed" class="notice notice-error no-print" role="alert">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v5.5" />
          <circle cx="12" cy="16.2" r=".5" />
        </svg>
        {{ c.copyFailed }}
      </p>

      <div v-if="sides" class="meta-grid">
        <div v-for="side in sides" :key="side.key" class="meta-card">
          <p class="meta-label">
            <span class="side-mark" :class="side.mark" aria-hidden="true"></span>
            {{ side.label }}
            <span v-if="side.peer && side.source" class="chip chip-plain">{{ c.importedFrom(side.source) }}</span>
          </p>
          <p class="meta-line">
            <span>{{ c.browserLabel }}</span> {{ side.meta.browser }} · {{ side.meta.platform }}
            <span v-if="side.key === 'b'" class="diff-chip" :class="{ differs: comparison.environmentDiffers }">
              {{ comparison.environmentDiffers ? c.different : c.same }}
            </span>
          </p>
          <p class="meta-line"><span>{{ c.timeLabel }}</span> {{ formatDate(side.meta.generatedAt) }}</p>
          <p class="meta-line">
            <span>{{ c.stunLabel }}</span>
            <code>{{ side.meta.stun.length ? side.meta.stun.join(', ') : c.none }}</code>
          </p>
          <p class="meta-line">
            <span>{{ c.turnLabel }}</span>
            <code>{{ side.meta.turn.length ? side.meta.turn.join(' ') : c.none }}</code>
            <span v-if="side.key === 'b'" class="diff-chip" :class="{ differs: comparison.inputsDiffer }">
              {{ comparison.inputsDiffer ? c.different : c.same }}
            </span>
          </p>
          <p v-if="side.languageNote" class="lang-note">{{ side.languageNote }}</p>
        </div>
      </div>

      <div class="tiles" role="group" :aria-label="c.title">
        <button
          v-for="tile in tiles"
          :key="tile.tone"
          class="tile"
          :class="['t-' + tile.tone, { active: toneFilter === tile.tone }]"
          type="button"
          :aria-pressed="toneFilter === tile.tone"
          @click="selectTone(tile.tone)"
        >
          <span class="tile-num">{{ tile.count }}</span>
          <span class="tile-label">{{ tile.label }}</span>
        </button>
      </div>

      <div v-if="comparison.differing > 0 && comparison.summary.same > 0" class="view-bar">
        <div class="segmented" role="group">
          <button type="button" :class="{ active: mode === 'diff' && !toneFilter }" @click="setMode('diff')">
            {{ c.filterDiff }}
          </button>
          <button type="button" :class="{ active: mode === 'all' && !toneFilter }" @click="setMode('all')">
            {{ c.filterAll }}
          </button>
        </div>
      </div>

      <div v-if="visibleGroups.length" class="compare-groups">
        <section v-for="group in visibleGroups" :key="group.group" class="compare-group">
          <h4 class="group-title">
            {{ group.label }} <span class="count">{{ group.rows.length }}</span>
          </h4>
          <article v-for="row in group.rows" :key="row.key" class="compare-row" :class="'row-' + row.tone">
            <div class="row-head">
              <span class="status-pair">
                <span class="badge" :class="row.statusA ? 'badge-' + row.statusA : 'badge-none'">
                  {{ row.statusA ? reportT.statuses[row.statusA] : '—' }}
                </span>
                <span class="arrow" aria-hidden="true">→</span>
                <span class="badge" :class="row.statusB ? 'badge-' + row.statusB : 'badge-none'">
                  {{ row.statusB ? reportT.statuses[row.statusB] : '—' }}
                </span>
              </span>
              <span class="tone-chip" :class="'tone-chip-' + row.tone">{{ toneLabel(row.tone) }}</span>
            </div>
            <h5>{{ row.title }}</h5>
            <p v-if="row.a && row.b && row.a.title !== row.b.title" class="peer-title">
              {{ rightLabel }}: {{ row.b.title }}
            </p>
            <div v-if="row.a && row.b && row.a.conclusion !== row.b.conclusion" class="conclusion-pair">
              <div class="concl">
                <span class="side-tag"><em class="side-mark side-a" aria-hidden="true"></em>{{ leftLabel }}</span>
                <p>{{ row.a.conclusion }}</p>
              </div>
              <div class="concl">
                <span class="side-tag"><em class="side-mark side-b" aria-hidden="true"></em>{{ rightLabel }}</span>
                <p>{{ row.b.conclusion }}</p>
              </div>
            </div>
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
    </template>
  </section>
</template>

<style scoped>
.compare {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow);
  padding: 20px 24px 22px;
  display: grid;
  gap: 14px;
}

.compare-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.compare-head h3 {
  font-size: 17px;
  letter-spacing: -0.015em;
}

/* import controls */

.dropzone {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border: 1.5px dashed var(--border-strong);
  border-radius: var(--radius);
  background: var(--surface-2);
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}

.dropzone:hover,
.dropzone:focus-visible {
  border-color: var(--accent);
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
}

.dropzone.dragging {
  border-color: var(--accent);
  border-style: solid;
  background: var(--accent-soft);
}

.dropzone.error {
  border-color: color-mix(in srgb, var(--fail) 45%, var(--border-strong));
}

.drop-icon {
  width: 38px;
  height: 38px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--accent);
  flex: none;
}

.drop-icon .icon {
  width: 19px;
  height: 19px;
}

.drop-copy {
  display: grid;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.drop-copy strong {
  font-size: 14.5px;
  font-weight: 650;
}

.drop-copy small {
  font-size: 12.5px;
  color: var(--muted);
  line-height: 1.4;
}

.drop-btn {
  pointer-events: none;
  flex: none;
}

.paste-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
}

@media (max-width: 640px) {
  .dropzone {
    flex-wrap: wrap;
  }

  .drop-btn {
    display: none;
  }

  .paste-row {
    grid-template-columns: 1fr;
  }

  .paste-actions {
    justify-content: flex-start;
  }
}

.paste {
  width: 100%;
  min-height: 62px;
  resize: vertical;
  font-family: var(--mono);
  font-size: 12.5px;
  color: var(--text);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 9px 11px;
  outline: none;
}

.paste:focus {
  border-color: var(--accent);
  background: var(--surface);
  box-shadow: var(--ring);
}

.paste-actions {
  display: flex;
  gap: 8px;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  border-radius: 10px;
  padding: 10px 13px;
  font-size: 13px;
  line-height: 1.5;
}

.notice .icon {
  margin-top: 1px;
}

.notice-error {
  background: var(--fail-bg);
  color: var(--fail);
  border: 1px solid color-mix(in srgb, var(--fail) 30%, transparent);
}

/* result */

.result-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.result-actions .icon {
  width: 15px;
  height: 15px;
}

.verdict {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.verdict .icon {
  width: 18px;
  height: 18px;
}

.verdict.ok {
  color: var(--pass);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.meta-card {
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-2);
  padding: 12px 14px;
  display: grid;
  gap: 5px;
  align-content: start;
  font-size: 12.5px;
}

.meta-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 2px;
}

.meta-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  word-break: break-word;
}

.meta-line > span:first-child {
  color: var(--muted);
  font-weight: 600;
  min-width: 60px;
}

.meta-line code {
  font-size: 11.5px;
  word-break: break-all;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 0 5px;
}

.side-mark {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 2px;
  flex: none;
}

.side-a {
  background: var(--accent);
}

.side-b {
  background: var(--warn);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0;
  text-transform: none;
  padding: 1px 8px;
  border-radius: 999px;
}

.chip-plain {
  background: var(--surface);
  color: var(--muted);
  border: 1px solid var(--border);
}

.diff-chip {
  font-size: 11px;
  font-weight: 650;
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
  font-size: 11.5px;
  color: var(--muted);
  font-style: italic;
}

/* stat tiles double as filters */

.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
  gap: 8px;
}

.tile {
  display: grid;
  gap: 2px;
  justify-items: start;
  text-align: left;
  font: inherit;
  background: var(--surface-2);
  border: 1px solid transparent;
  border-radius: var(--radius);
  padding: 10px 12px;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease, transform 0.08s ease;
}

.tile:hover {
  border-color: var(--border-strong);
}

.tile:active {
  transform: translateY(1px);
}

.tile-num {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.tile-label {
  font-size: 12px;
  font-weight: 550;
  color: var(--muted);
}

.tile.t-worse .tile-num {
  color: var(--fail);
}

.tile.t-better .tile-num {
  color: var(--pass);
}

.tile.t-changed .tile-num {
  color: var(--info);
}

.tile.t-only-a .tile-num,
.tile.t-only-b .tile-num {
  color: var(--warn);
}

.tile.t-same .tile-num {
  color: var(--skip);
}

.tile.active {
  border-color: currentColor;
}

.tile.t-worse.active {
  background: var(--fail-bg);
  color: var(--fail);
}

.tile.t-better.active {
  background: var(--pass-bg);
  color: var(--pass);
}

.tile.t-changed.active {
  background: var(--info-bg);
  color: var(--info);
}

.tile.t-only-a.active,
.tile.t-only-b.active {
  background: var(--warn-bg);
  color: var(--warn);
}

.tile.t-same.active {
  background: var(--skip-bg);
  color: var(--skip);
}

.tile.active .tile-label {
  color: inherit;
}

.view-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.segmented {
  display: inline-flex;
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 2px;
  gap: 2px;
}

.segmented button {
  font: inherit;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--muted);
  background: transparent;
  border: none;
  border-radius: 7px;
  padding: 5px 12px;
  cursor: pointer;
}

.segmented button.active {
  background: var(--surface);
  color: var(--text);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.12);
}

/* diff rows */

.compare-groups {
  display: grid;
  gap: 14px;
}

.group-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 8px;
}

.group-title .count {
  font-size: 11px;
  font-weight: 650;
  letter-spacing: 0;
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 7px;
}

.compare-row {
  display: grid;
  gap: 5px;
  border: 1px solid var(--border);
  border-left: 3px solid var(--border-strong);
  border-radius: var(--radius-sm);
  padding: 11px 13px;
  margin-bottom: 8px;
}

.compare-row.row-worse {
  border-left-color: var(--fail);
}

.compare-row.row-better {
  border-left-color: var(--pass);
}

.compare-row.row-changed {
  border-left-color: var(--info);
}

.compare-row.row-only-a,
.compare-row.row-only-b {
  border-left-color: var(--warn);
}

.row-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.status-pair {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.arrow {
  color: var(--muted);
  font-size: 12px;
}

.badge {
  display: inline-flex;
  align-items: center;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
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
  font-size: 11px;
  font-weight: 700;
  padding: 2px 9px;
  border-radius: 999px;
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

h5 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.peer-title {
  font-size: 12px;
  color: var(--muted);
}

.conclusion-pair {
  margin-top: 4px;
  display: grid;
  gap: 6px;
}

.concl {
  background: var(--surface-2);
  border-radius: 7px;
  padding: 7px 10px;
  display: grid;
  gap: 2px;
}

.side-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--muted);
}

.concl p {
  font-size: 13px;
  line-height: 1.5;
}

.ev-diff {
  margin-top: 4px;
}

.ev-title {
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--muted);
  margin-bottom: 4px;
}

.ev-diff dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 3px 12px;
  margin: 0;
  padding: 7px 10px;
  background: var(--surface-2);
  border-radius: 7px;
  font-size: 12px;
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

@media (max-width: 720px) {
  .compare {
    padding: 18px 16px;
  }

  .meta-grid {
    grid-template-columns: 1fr;
  }
}
</style>
