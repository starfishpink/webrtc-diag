<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import ReportCompare from './ReportCompare.vue';
import ReportView from './ReportView.vue';
import { uiStrings } from '../i18n/ui';
import { runDiagnostics, type ProgressEvent, type Stage } from '../lib/collect';
import {
  applyAutoFormat,
  formatStunInput,
  formatTurnRow,
  parseStunInput,
  parseTurnRow,
  type TurnRowInput,
} from '../lib/collect/turn-url';
import type { Locale, ReportDocument, RunDocument, TurnInput } from '../lib/normalize/types';
import { buildReportFromRun } from '../lib/report/build';
import { decodeShare, encodeShareWithinBudget, peerHashOf, SHARE_BUDGET_CHARS } from '../lib/report/share';
import { withBase } from '../lib/url';

type StageStatus = 'pending' | 'running' | 'done' | 'skipped';
type RunStage = Exclude<Stage, 'done'>;

interface StageRow {
  stage: RunStage;
  status: StageStatus;
}

interface SetupCounts {
  stun: number;
  turn: number;
  loopback: boolean;
  devices: boolean;
}

const STAGE_ORDER: RunStage[] = ['env', 'ice', 'nat', 'turn', 'turnRelay', 'capabilities', 'loopback', 'media'];

const DEFAULT_STUN = 'stun:stun.l.google.com:19302\nstun:stun.cloudflare.com:3478';
/** Only non-sensitive settings are remembered; TURN rows (and credentials) are never stored. */
const PREFS_KEY = 'webrtc-diag:prefs:v1';
/**
 * The last run's share payload (`v=3&d=…`, already masked) is kept for the
 * current tab only, so the report survives a refresh or a language switch
 * (which is a navigation) without persisting credentials or raw addresses.
 */
const SNAPSHOT_KEY = 'webrtc-diag:last-run:v1';
const SHARE_HASH_PATTERN = /^v=\d+&d=/;

const props = defineProps<{ locale: Locale }>();
const t = computed(() => uiStrings(props.locale).test);

const stunText = ref(DEFAULT_STUN);
const turnRows = reactive<TurnRowInput[]>([]);
const checkLoopback = ref(true);
const checkDevices = ref(false);
const autoFormat = ref(true);

const running = ref(false);
const cancelled = ref(false);
const errorMessage = ref<string | null>(null);
const report = ref<ReportDocument | null>(null);
const shareUrl = ref<string | null>(null);
const shareNote = ref('');
const progress = ref<StageRow[]>(STAGE_ORDER.map((stage) => ({ stage, status: 'pending' })));
const configOpen = ref(true);

/** Raw run of the last run in this page view, kept in memory only. */
const lastRun = ref<RunDocument | null>(null);
/** Share payload of the report currently shown (from this run or restored). */
const currentHash = ref<string | null>(null);
/** Setup summary of a restored report, since the form cannot hold TURN credentials. */
const restoredCounts = ref<SetupCounts | null>(null);
/** Peer report carried by an opened compare link. */
const restoredPeer = ref<ReportDocument | null>(null);

let controller: AbortController | null = null;

const showForm = computed(() => configOpen.value || (!report.value && !running.value));
const showProgress = computed(
  () => running.value || (!report.value && progress.value.some((row) => row.status !== 'pending')),
);

const processedCount = computed(
  () => progress.value.filter((row) => row.status === 'done' || row.status === 'skipped').length,
);
const progressPercent = computed(() => Math.round((processedCount.value / progress.value.length) * 100));
const runningRow = computed(() => progress.value.find((row) => row.status === 'running') ?? null);
const currentLabel = computed(() => {
  if (runningRow.value) return t.value.stages[runningRow.value.stage];
  return cancelled.value ? t.value.cancelledLabel : t.value.runDiagnostic;
});

const setupSummary = computed(() => {
  if (restoredCounts.value) return t.value.setupSummary(restoredCounts.value);
  return t.value.setupSummary({
    stun: parsedStun.value.urls.length,
    turn: parseTurn().length,
    loopback: checkLoopback.value,
    devices: checkDevices.value,
  });
});

const restoredPeerHash = computed(() => {
  const hash = currentHash.value;
  if (!hash) return undefined;
  return peerHashOf(hash) ?? undefined;
});

/** The summary is rendered as individual segments so each one stays on a line when wrapping. */
const setupSummaryParts = computed(() => setupSummary.value.split(/\s*·\s*/).filter(Boolean));

const parsedStun = computed(() => parseStunInput(stunText.value));
const stunInvalid = computed(() => parsedStun.value.invalid);
const turnParsedRows = computed(() => turnRows.map((row) => parseTurnRow(row)));
const turnInvalidCount = computed(() => turnParsedRows.value.filter((row) => row.invalid).length);
const hasInvalidInput = computed(() => stunInvalid.value.length > 0 || turnInvalidCount.value > 0);

function isTurnRowInvalid(index: number): boolean {
  return turnParsedRows.value[index]?.invalid ?? false;
}

function parseTurn(): TurnInput[] {
  return turnParsedRows.value.flatMap((parsed) => parsed.entries);
}

/** Rewrites the STUN field on blur into its canonical form when auto-format is on. */
function formatStunField(): void {
  if (running.value || !autoFormat.value) return;
  stunText.value = formatStunInput(stunText.value);
}

/** Rewrites one TURN row on blur: adds the scheme and splits inline `user:pass@`. */
function formatTurnField(row: TurnRowInput): void {
  if (running.value || !autoFormat.value) return;
  const formatted = formatTurnRow(row);
  row.urls = formatted.urls;
  row.username = formatted.username;
  row.credential = formatted.credential;
}

/** Formats every field at once, e.g. when the toggle is switched back on. */
function formatAll(): void {
  if (running.value || !autoFormat.value) return;
  const next = applyAutoFormat(
    { stunText: stunText.value, turnRows: turnRows.map((row) => ({ ...row })) },
    true,
  );
  stunText.value = next.stunText;
  next.turnRows.forEach((row, index) => {
    const target = turnRows[index];
    if (!target) return;
    target.urls = row.urls;
    target.username = row.username;
    target.credential = row.credential;
  });
}

function loadPrefs(): void {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return;
    const data = JSON.parse(raw) as Record<string, unknown>;
    if (typeof data.stun === 'string' && data.stun.trim()) stunText.value = data.stun;
    if (typeof data.loopback === 'boolean') checkLoopback.value = data.loopback;
    if (typeof data.devices === 'boolean') checkDevices.value = data.devices;
    if (typeof data.autoFormat === 'boolean') autoFormat.value = data.autoFormat;
  } catch {
    // Storage may be unavailable (private mode, blocked cookies); defaults stay.
  }
}

function savePrefs(): void {
  try {
    window.localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        stun: stunText.value,
        loopback: checkLoopback.value,
        devices: checkDevices.value,
        autoFormat: autoFormat.value,
      }),
    );
  } catch {
    // Ignore quota / availability errors: remembering settings is best-effort.
  }
}

function sharePath(): string {
  return withBase(props.locale === 'zh' ? '/zh/report' : '/report');
}

function shareUrlOf(hash: string): string {
  return `${window.location.origin}${sharePath()}#${hash}`;
}

function shareNoteOf(hash: string): string {
  return hash.length > SHARE_BUDGET_CHARS ? t.value.shareLongNote(hash.length) : '';
}

/** Puts the share payload in the address bar so a language switch carries it along. */
function replaceLocationHash(hash: string | null): void {
  try {
    const base = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, '', hash ? `${base}#${hash}` : base);
  } catch {
    // History may be unavailable in sandboxed documents; persistence is best-effort.
  }
}

function clearShareHashFromUrl(): void {
  if (SHARE_HASH_PATTERN.test(window.location.hash.replace(/^#/, ''))) replaceLocationHash(null);
}

function readSnapshot(): string | null {
  try {
    const value = window.sessionStorage.getItem(SNAPSHOT_KEY);
    return value && SHARE_HASH_PATTERN.test(value) ? value : null;
  } catch {
    return null;
  }
}

function writeSnapshot(hash: string): void {
  try {
    window.sessionStorage.setItem(SNAPSHOT_KEY, hash);
  } catch {
    // Storage may be unavailable; the report is still shown and shareable.
  }
}

function clearSnapshot(): void {
  try {
    window.sessionStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // Ignore availability errors.
  }
}

function summarizeReport(doc: ReportDocument): SetupCounts {
  const has = (id: string) => doc.checks.some((check) => check.id === id);
  return {
    stun: doc.inputs.stun.length,
    turn: doc.inputs.turn.length,
    loopback: !has('loopback.not-run'),
    devices: !has('media.not-run'),
  };
}

/** Rebuilds a report from a share payload in the page language. */
function restoreFromHash(rawHash: string): boolean {
  const decoded = decodeShare(`#${rawHash}`, props.locale);
  if (!decoded.ok) return false;
  report.value = decoded.report;
  currentHash.value = rawHash;
  shareUrl.value = shareUrlOf(rawHash);
  shareNote.value = shareNoteOf(rawHash);
  restoredCounts.value = summarizeReport(decoded.report);
  restoredPeer.value = decoded.peer ?? null;
  configOpen.value = false;
  return true;
}

/** True when a report was restored from the URL or tab snapshot on load. */
let restoredOnLoad = false;

function restoreInitialState(): void {
  const raw = window.location.hash.replace(/^#/, '');
  if (SHARE_HASH_PATTERN.test(raw)) {
    restoredOnLoad = restoreFromHash(raw);
    return;
  }
  const snapshot = readSnapshot();
  if (snapshot && restoreFromHash(snapshot)) {
    replaceLocationHash(snapshot);
    restoredOnLoad = true;
  }
}

/** Recomputes the shown report in a new language, keeping every observation. */
function rebuildForLocale(locale: Locale): void {
  if (lastRun.value) {
    const run: RunDocument = { ...lastRun.value, locale };
    lastRun.value = run;
    const built = buildReportFromRun(run, report.value?.generatedAt);
    report.value = built;
    const encoding = encodeShareWithinBudget(run, built.generatedAt);
    currentHash.value = encoding.hash;
    shareUrl.value = shareUrlOf(encoding.hash);
    shareNote.value = encoding.withinBudget ? '' : t.value.shareLongNote(encoding.length);
    writeSnapshot(encoding.hash);
    replaceLocationHash(encoding.hash);
    return;
  }
  const hash = currentHash.value;
  if (!hash) return;
  const decoded = decodeShare(`#${hash}`, locale);
  if (!decoded.ok) return;
  report.value = decoded.report;
  shareUrl.value = shareUrlOf(hash);
  shareNote.value = shareNoteOf(hash);
  restoredCounts.value = summarizeReport(decoded.report);
  restoredPeer.value = decoded.peer ?? null;
}

if (typeof window !== 'undefined') {
  loadPrefs();
  restoreInitialState();
}

watch([stunText, checkLoopback, checkDevices, autoFormat], savePrefs);
watch(autoFormat, (enabled) => {
  if (enabled) formatAll();
});
watch(() => props.locale, rebuildForLocale);

function addTurnRow(): void {
  turnRows.push({ urls: '', username: '', credential: '' });
}

function removeTurnRow(index: number): void {
  turnRows.splice(index, 1);
}

function onProgress(event: ProgressEvent): void {
  const row = progress.value.find((item) => item.stage === event.stage);
  if (!row) return;
  if (event.status === 'start') row.status = 'running';
  else if (event.status === 'skipped') row.status = 'skipped';
  else row.status = 'done';
}

async function run(): Promise<void> {
  if (running.value || hasInvalidInput.value) return;

  report.value = null;
  shareUrl.value = null;
  shareNote.value = '';
  lastRun.value = null;
  currentHash.value = null;
  restoredCounts.value = null;
  restoredPeer.value = null;
  clearSnapshot();
  clearShareHashFromUrl();
  errorMessage.value = null;
  cancelled.value = false;
  progress.value = STAGE_ORDER.map((stage) => ({ stage, status: 'pending' as StageStatus }));
  running.value = true;
  controller = new AbortController();

  try {
    const runDocument = await runDiagnostics({
      stun: parsedStun.value.urls,
      turn: parseTurn(),
      loopback: checkLoopback.value,
      devices: checkDevices.value,
      locale: props.locale,
      signal: controller.signal,
      onProgress,
    });

    const built = buildReportFromRun(runDocument);
    lastRun.value = runDocument;
    report.value = built;
    cancelled.value = runDocument.aborted;
    configOpen.value = false;

    // The link carries the collected parameters, not the report: the share
    // page recomputes the findings from them.
    const encoding = encodeShareWithinBudget(runDocument, built.generatedAt);
    currentHash.value = encoding.hash;
    shareUrl.value = shareUrlOf(encoding.hash);
    writeSnapshot(encoding.hash);
    replaceLocationHash(encoding.hash);
    if (!encoding.withinBudget) {
      shareNote.value = t.value.shareLongNote(encoding.length);
    }

    await nextTick();
    requestAnimationFrame(() => {
      document.getElementById('report-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : String(error);
  } finally {
    running.value = false;
    controller = null;
  }
}

/** Fallback offered next to the "link is too long" notice. */
function downloadReportJson(): void {
  if (!report.value) return;
  const blob = new Blob([JSON.stringify(report.value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `webrtc-diag-report-${report.value.generatedAt.replace(/[:.]/g, '-')}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function cancel(): void {
  controller?.abort();
}

onBeforeUnmount(() => controller?.abort());

// A report restored from a share link or tab snapshot should be visible right
// away, even when the tool lives below the landing hero (or after a language
// switch reloads the page at the top).
onMounted(() => {
  if (!restoredOnLoad) return;
  requestAnimationFrame(() => {
    document.getElementById('tool-root')?.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
});

</script>

<template>
  <div id="tool-root" class="tool">
    <div v-if="report && !showForm" class="config-bar no-print">
      <div class="bar-summary">
        <span class="bar-mark" :class="{ busy: running }" aria-hidden="true"></span>
        <span class="bar-text">
          <span v-for="part in setupSummaryParts" :key="part" class="bar-seg">{{ part }}</span>
        </span>
      </div>
      <div class="bar-actions">
        <button class="btn btn-ghost btn-small" type="button" :disabled="running" @click="configOpen = true">
          {{ t.editSetup }}
        </button>
        <button class="btn btn-primary btn-small" type="button" :disabled="running || hasInvalidInput" @click="run">
          {{ running ? t.running : t.runAgain }}
        </button>
        <button v-if="running" class="btn btn-ghost btn-small" type="button" @click="cancel">{{ t.cancel }}</button>
      </div>
    </div>

    <form v-else class="config no-print" @submit.prevent="run">
      <div class="field">
        <label class="field-label" for="stun-input">{{ t.stunLabel }}</label>
        <textarea
          id="stun-input"
          v-model="stunText"
          class="mono"
          rows="2"
          spellcheck="false"
          autocomplete="off"
          :placeholder="t.stunPlaceholder"
          :disabled="running"
          :aria-invalid="stunInvalid.length > 0"
          aria-describedby="stun-invalid"
          @blur="formatStunField"
        ></textarea>
        <p v-if="stunInvalid.length" id="stun-invalid" class="field-error" role="alert">
          {{ t.stunInvalidNote(stunInvalid.join(', ')) }}
        </p>
      </div>

      <div class="field">
        <div class="field-head">
          <span class="field-label">{{ t.turnLabel }}</span>
          <span class="optional">{{ t.optional }}</span>
        </div>
        <div v-for="(row, index) in turnRows" :key="index" class="turn-row">
          <input
            v-model="row.urls"
            class="mono turn-url"
            :class="{ invalid: isTurnRowInvalid(index) }"
            type="text"
            spellcheck="false"
            autocomplete="off"
            :placeholder="t.turnUriPlaceholder"
            :aria-label="t.turnUriAria"
            :aria-invalid="isTurnRowInvalid(index)"
            aria-describedby="turn-invalid"
            :disabled="running"
            @blur="formatTurnField(row)"
          />
          <input
            v-model="row.username"
            type="text"
            spellcheck="false"
            autocomplete="off"
            :placeholder="t.turnUserPlaceholder"
            :aria-label="t.turnUserAria"
            :disabled="running"
          />
          <input
            v-model="row.credential"
            type="password"
            autocomplete="off"
            :placeholder="t.turnCredentialPlaceholder"
            :aria-label="t.turnCredentialAria"
            :disabled="running"
          />
          <button
            class="btn btn-ghost btn-small remove-turn"
            type="button"
            :disabled="running"
            :aria-label="t.remove"
            :title="t.remove"
            @click="removeTurnRow(index)"
          >
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <p v-if="turnInvalidCount" id="turn-invalid" class="field-error" role="alert">
          {{ t.turnInvalidNote }}
        </p>
        <button class="btn btn-ghost btn-small add-turn" type="button" :disabled="running" @click="addTurnRow">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {{ t.addTurn }}
        </button>
      </div>

      <label class="format-toggle" :class="{ on: autoFormat }">
        <input v-model="autoFormat" class="sr-only" type="checkbox" :disabled="running" />
        <span class="switch" aria-hidden="true"></span>
        <span class="format-text">
          <strong>{{ t.autoFormatLabel }}</strong>
          <small>{{ t.autoFormatCaption }}</small>
        </span>
      </label>

      <div class="toggles">
        <label class="toggle-card" :class="{ on: checkLoopback }">
          <input v-model="checkLoopback" class="sr-only" type="checkbox" :disabled="running" />
          <span class="toggle-icon" aria-hidden="true">
            <svg class="icon" viewBox="0 0 24 24">
              <path d="M20 12a8 8 0 1 1-2.4-5.7" />
              <path d="M20 4.5V9h-4.5" />
            </svg>
          </span>
          <span class="toggle-text">
            <strong>{{ t.loopbackLabel }}</strong>
            <small>{{ t.loopbackCaption }}</small>
          </span>
          <span class="switch" aria-hidden="true"></span>
        </label>

        <label class="toggle-card" :class="{ on: checkDevices }">
          <input v-model="checkDevices" class="sr-only" type="checkbox" :disabled="running" />
          <span class="toggle-icon" aria-hidden="true">
            <svg class="icon" viewBox="0 0 24 24">
              <rect x="4" y="6" width="11" height="12" rx="2.5" />
              <circle cx="9.5" cy="12" r="2.6" />
              <path d="M15 10.5l5-2.5v8l-5-2.5" />
            </svg>
          </span>
          <span class="toggle-text">
            <strong>{{ t.devicesLabel }}</strong>
            <small>{{ t.devicesCaption }}</small>
          </span>
          <span class="switch" aria-hidden="true"></span>
        </label>
      </div>

      <div class="actions">
        <button class="btn btn-primary btn-lg" type="submit" :disabled="running || hasInvalidInput">
          {{ running ? t.running : report ? t.runAgain : t.runDiagnostic }}
        </button>
        <button v-if="running" class="btn btn-ghost" type="button" @click="cancel">{{ t.cancel }}</button>
        <span class="meta-chips">
          <span class="meta-chip">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
              <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
            </svg>
            {{ t.localChip }}
          </span>
          <span class="meta-chip">
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" />
              <path d="M12 7.5V12l3 2" />
            </svg>
            {{ t.durationChip }}
          </span>
        </span>
      </div>
    </form>

    <section v-if="showProgress" class="run-progress no-print" aria-live="polite" :aria-label="t.progressAria">
      <div class="progress-head">
        <span v-if="running" class="spinner" aria-hidden="true"></span>
        <span v-else class="progress-done" aria-hidden="true">
          <svg class="icon" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </span>
        <strong class="progress-title">{{ currentLabel }}</strong>
        <span class="progress-count">{{ processedCount }} / {{ progress.length }}</span>
      </div>
      <div class="progress-bar" role="progressbar" :aria-valuenow="progressPercent" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: progressPercent + '%' }"></span>
      </div>
      <ol class="stage-list">
        <li v-for="row in progress" :key="row.stage" :class="row.status">
          <span class="stage-mark" aria-hidden="true">
            <svg v-if="row.status === 'done'" class="icon" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            <svg v-else-if="row.status === 'skipped'" class="icon" viewBox="0 0 24 24"><path d="M6 12h12m0 0-4-4m4 4-4 4" /></svg>
            <span v-else-if="row.status === 'running'" class="mini-spin"></span>
            <span v-else class="mini-dot"></span>
          </span>
          <span class="stage-name">{{ t.stages[row.stage] }}</span>
          <span class="sr-only">{{ t.statusLabels[row.status] }}</span>
        </li>
      </ol>
    </section>

    <p v-if="errorMessage" class="notice notice-error" role="alert">{{ t.errorPrefix }}{{ errorMessage }}</p>
    <p v-if="cancelled" class="notice">{{ t.cancelledNotice }}</p>

    <div id="report-anchor" class="report-wrap">
      <template v-if="report">
        <div v-if="shareNote" class="notice no-print share-note" role="status">
          <span>{{ shareNote }}</span>
          <button class="btn btn-ghost btn-small" type="button" @click="downloadReportJson">
            {{ t.downloadJson }}
          </button>
        </div>
        <ReportView :report="report" :share-url="shareUrl" :locale="props.locale" />
        <ReportCompare
          :base-report="report"
          :locale="props.locale"
          :share-url="shareUrl ?? undefined"
          :initial-peer="restoredPeer ?? undefined"
          :initial-peer-hash="restoredPeerHash"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.tool {
  display: grid;
  gap: 16px;
}

.config {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 24px 24px 22px;
  display: grid;
  gap: 22px;
  box-shadow: var(--shadow);
}

/* collapsed setup summary once a report exists */

.config-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 10px 12px 10px 16px;
  box-shadow: var(--shadow);
}

.bar-summary {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.bar-mark {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--pass);
  flex: none;
}

.bar-mark.busy {
  background: var(--accent);
  animation: pulse 1s ease-in-out infinite;
}

.bar-text {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 13px;
  color: var(--muted);
  font-family: var(--mono);
  min-width: 0;
}

.bar-seg {
  white-space: nowrap;
}

.bar-seg + .bar-seg::before {
  content: '·';
  margin: 0 6px;
  opacity: 0.55;
}

.bar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.field {
  display: grid;
  gap: 8px;
}

.field-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-label {
  font-weight: 650;
  font-size: 14.5px;
}

.optional {
  font-weight: 600;
  font-size: 11.5px;
  color: var(--muted);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 8px;
}

.field-error {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--fail);
  overflow-wrap: anywhere;
}

.format-toggle {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  justify-self: start;
  cursor: pointer;
  color: var(--muted);
}

.format-toggle:has(input:focus-visible) .switch {
  box-shadow: var(--ring);
}

.format-toggle:has(input:disabled) {
  opacity: 0.6;
  cursor: not-allowed;
}

.format-toggle.on .switch {
  background: var(--accent);
}

.format-toggle.on .switch::after {
  transform: translateX(14px);
}

.format-text {
  display: grid;
  gap: 1px;
}

.format-text strong {
  font-size: 13px;
  font-weight: 650;
  color: var(--text);
}

.format-text small {
  font-size: 12px;
  line-height: 1.35;
}

.turn-row input.invalid {
  border-color: var(--fail);
  background: color-mix(in srgb, var(--fail) 6%, var(--surface-2));
}

.mono {
  font-family: var(--mono);
  font-size: 13px;
}

textarea,
input[type='text'],
input[type='password'] {
  width: 100%;
  font-family: inherit;
  font-size: 14px;
  color: var(--text);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 9px;
  padding: 10px 12px;
  outline: none;
  transition: border-color 0.12s ease, box-shadow 0.12s ease, background 0.12s ease;
}

textarea {
  resize: vertical;
  min-height: 62px;
  line-height: 1.55;
}

textarea:hover,
input[type='text']:hover,
input[type='password']:hover {
  border-color: var(--border-strong);
}

textarea:focus,
input:focus {
  border-color: var(--accent);
  background: var(--surface);
  box-shadow: var(--ring);
}

input:disabled,
textarea:disabled {
  opacity: 0.6;
}

.turn-row {
  display: grid;
  grid-template-columns: minmax(0, 2.1fr) minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
}

.remove-turn {
  padding: 8px;
}

@media (max-width: 720px) {
  .turn-row {
    grid-template-columns: 1fr auto;
  }

  .turn-row .turn-url {
    grid-column: 1 / -1;
  }

  .turn-row .remove-turn {
    grid-column: 2;
    grid-row: 2;
  }
}

.add-turn {
  justify-self: start;
}

.toggles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 620px) {
  .toggles {
    grid-template-columns: 1fr;
  }
}

.toggle-card {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 11px 13px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.toggle-card:hover {
  border-color: var(--border-strong);
}

.toggle-card.on {
  border-color: color-mix(in srgb, var(--accent) 45%, var(--border));
  background: color-mix(in srgb, var(--accent) 6%, var(--surface));
}

.toggle-card:has(input:focus-visible) {
  box-shadow: var(--ring);
}

.toggle-card:has(input:disabled) {
  opacity: 0.6;
  cursor: not-allowed;
}

.toggle-icon {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-2);
  color: var(--muted);
  flex: none;
}

.toggle-card.on .toggle-icon {
  background: var(--accent-soft);
  color: var(--accent);
}

.toggle-text {
  display: grid;
  gap: 1px;
  min-width: 0;
  flex: 1;
}

.toggle-text strong {
  font-size: 14px;
  font-weight: 650;
}

.toggle-text small {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.35;
}

.switch {
  position: relative;
  width: 34px;
  height: 20px;
  border-radius: 999px;
  background: var(--border-strong);
  flex: none;
  transition: background 0.15s ease;
}

.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #ffffff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.15s ease;
}

.toggle-card.on .switch {
  background: var(--accent);
}

.toggle-card.on .switch::after {
  transform: translateX(14px);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
}

.meta-chips {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-left: auto;
}

.meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12.5px;
  color: var(--muted);
  background: var(--surface-2);
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 4px 10px 4px 7px;
}

.meta-chip .icon {
  width: 13px;
  height: 13px;
}

@media (max-width: 620px) {
  .meta-chips {
    margin-left: 0;
  }
}

/* running progress */

.run-progress {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 16px 18px 16px;
  display: grid;
  gap: 12px;
  box-shadow: var(--shadow);
}

.progress-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.spinner {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  border: 2px solid var(--accent-soft);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
  flex: none;
}

.progress-done {
  display: inline-flex;
  color: var(--pass);
}

.progress-title {
  font-size: 14.5px;
  font-weight: 650;
}

.progress-count {
  margin-left: auto;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  color: var(--muted);
}

.progress-bar {
  height: 5px;
  border-radius: 999px;
  background: var(--surface-3);
  overflow: hidden;
}

.progress-bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--accent);
  transition: width 0.3s ease;
}

.stage-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.stage-list li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  color: var(--muted);
  background: var(--surface-2);
  border: 1px solid transparent;
  border-radius: 999px;
  padding: 4px 10px 4px 7px;
  transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.stage-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  flex: none;
}

.stage-mark .icon {
  width: 13px;
  height: 13px;
  stroke-width: 2.2;
}

.mini-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--border-strong);
}

.mini-spin {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--accent) 30%, transparent);
  border-top-color: var(--accent);
  animation: spin 0.8s linear infinite;
}

.stage-list li.running {
  color: var(--text);
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 35%, transparent);
  font-weight: 600;
}

.stage-list li.done {
  color: var(--text);
}

.stage-list li.done .stage-mark {
  color: var(--pass);
}

.stage-list li.done .icon {
  color: var(--pass);
}

.stage-list li.skipped {
  opacity: 0.65;
}

.stage-list li.skipped .stage-mark {
  color: var(--skip);
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.35;
  }
}

.notice {
  background: var(--warn-bg);
  color: var(--warn);
  border: 1px solid color-mix(in srgb, var(--warn) 30%, transparent);
  border-radius: 10px;
  padding: 10px 14px;
  font-size: 13.5px;
}

.notice-error {
  background: var(--fail-bg);
  color: var(--fail);
  border-color: color-mix(in srgb, var(--fail) 30%, transparent);
}

.share-note {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.share-note .btn {
  color: inherit;
  border-color: color-mix(in srgb, var(--warn) 40%, transparent);
}

.report-wrap {
  display: grid;
  gap: 16px;
  scroll-margin-top: 74px;
}

.report-wrap:empty {
  display: none;
}
</style>
