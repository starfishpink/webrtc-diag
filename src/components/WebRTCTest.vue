<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref } from 'vue';
import ReportCompare from './ReportCompare.vue';
import ReportView from './ReportView.vue';
import { uiStrings } from '../i18n/ui';
import { runDiagnostics, type ProgressEvent, type Stage } from '../lib/collect';
import type { Locale, ReportDocument, TurnInput } from '../lib/normalize/types';
import { buildReportFromRun } from '../lib/report/build';
import { encodeShareWithinBudget } from '../lib/report/share';
import { withBase } from '../lib/url';

type StageStatus = 'pending' | 'running' | 'done' | 'skipped';
type RunStage = Exclude<Stage, 'done'>;

interface StageRow {
  stage: RunStage;
  status: StageStatus;
}

const STAGE_ORDER: RunStage[] = ['env', 'ice', 'nat', 'turn', 'turnRelay', 'capabilities', 'loopback', 'media'];

const DEFAULT_STUN = 'stun:stun.l.google.com:19302\nstun:stun.cloudflare.com:3478';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => uiStrings(props.locale).test);

const stunText = ref(DEFAULT_STUN);
const turnRows = reactive<Array<{ urls: string; username: string; credential: string }>>([]);
const checkLoopback = ref(true);
const checkDevices = ref(false);

const running = ref(false);
const cancelled = ref(false);
const errorMessage = ref<string | null>(null);
const report = ref<ReportDocument | null>(null);
const shareUrl = ref<string | null>(null);
const shareNote = ref('');
const progress = ref<StageRow[]>(STAGE_ORDER.map((stage) => ({ stage, status: 'pending' })));
const configOpen = ref(true);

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

const setupSummary = computed(() =>
  t.value.setupSummary({
    stun: parseStun().length,
    turn: parseTurn().length,
    loopback: checkLoopback.value,
    devices: checkDevices.value,
  }),
);

function parseStun(): string[] {
  return stunText.value
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseTurn(): TurnInput[] {
  return turnRows
    .map((row) => ({
      urls: row.urls
        .split(/[\s,]+/)
        .map((value) => value.trim())
        .filter(Boolean),
      username: row.username.trim() || undefined,
      credential: row.credential.trim() || undefined,
    }))
    .filter((entry) => entry.urls.length > 0);
}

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
  if (running.value) return;

  report.value = null;
  shareUrl.value = null;
  shareNote.value = '';
  errorMessage.value = null;
  cancelled.value = false;
  progress.value = STAGE_ORDER.map((stage) => ({ stage, status: 'pending' as StageStatus }));
  running.value = true;
  controller = new AbortController();

  try {
    const runDocument = await runDiagnostics({
      stun: parseStun(),
      turn: parseTurn(),
      loopback: checkLoopback.value,
      devices: checkDevices.value,
      locale: props.locale,
      signal: controller.signal,
      onProgress,
    });

    const built = buildReportFromRun(runDocument);
    report.value = built;
    cancelled.value = runDocument.aborted;
    configOpen.value = false;

    // The link carries the collected parameters, not the report: the share
    // page recomputes the findings from them.
    const encoding = encodeShareWithinBudget(runDocument, built.generatedAt);
    const reportPath = props.locale === 'zh' ? '/zh/report' : '/report';
    shareUrl.value = `${window.location.origin}${withBase(reportPath)}#${encoding.hash}`;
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

function cancel(): void {
  controller?.abort();
}

onBeforeUnmount(() => controller?.abort());
</script>

<template>
  <div class="tool">
    <div v-if="report && !showForm" class="config-bar no-print">
      <div class="bar-summary">
        <span class="bar-mark" :class="{ busy: running }" aria-hidden="true"></span>
        <span class="bar-text">{{ setupSummary }}</span>
      </div>
      <div class="bar-actions">
        <button class="btn btn-ghost btn-small" type="button" :disabled="running" @click="configOpen = true">
          {{ t.editSetup }}
        </button>
        <button class="btn btn-primary btn-small" type="button" :disabled="running" @click="run">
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
        ></textarea>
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
            type="text"
            spellcheck="false"
            autocomplete="off"
            :placeholder="t.turnUriPlaceholder"
            :aria-label="t.turnUriAria"
            :disabled="running"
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
        <button class="btn btn-ghost btn-small add-turn" type="button" :disabled="running" @click="addTurnRow">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          {{ t.addTurn }}
        </button>
      </div>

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
        <button class="btn btn-primary btn-lg" type="submit" :disabled="running">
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
        <p v-if="shareNote" class="notice no-print">{{ shareNote }}</p>
        <ReportView :report="report" :share-url="shareUrl" :locale="props.locale" />
        <ReportCompare :base-report="report" :locale="props.locale" />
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
  font-size: 13px;
  color: var(--muted);
  font-family: var(--mono);
  overflow-wrap: anywhere;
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

.report-wrap {
  display: grid;
  gap: 16px;
  scroll-margin-top: 74px;
}

.report-wrap:empty {
  display: none;
}
</style>
