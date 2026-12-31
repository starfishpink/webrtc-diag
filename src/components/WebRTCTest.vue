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
const turnRows = reactive<Array<{ urls: string; username: string; credential: string }>>([
  { urls: '', username: '', credential: '' },
]);
const checkLoopback = ref(true);
const checkDevices = ref(false);

const running = ref(false);
const cancelled = ref(false);
const errorMessage = ref<string | null>(null);
const report = ref<ReportDocument | null>(null);
const shareUrl = ref<string | null>(null);
const shareNote = ref('');
const progress = ref<StageRow[]>(STAGE_ORDER.map((stage) => ({ stage, status: 'pending' })));

let controller: AbortController | null = null;

const showProgress = computed(
  () => running.value || (!report.value && progress.value.some((row) => row.status !== 'pending')),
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
  if (turnRows.length === 0) addTurnRow();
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

    // The link carries the collected parameters, not the report: the share
    // page recomputes the findings from them.
    const encoding = encodeShareWithinBudget(runDocument, built.generatedAt);
    const reportPath = props.locale === 'zh' ? '/zh/report' : '/report';
    shareUrl.value = `${window.location.origin}${withBase(reportPath)}#${encoding.hash}`;
    if (!encoding.withinBudget) {
      shareNote.value = t.value.shareLongNote(encoding.length);
    }

    await nextTick();
    document.getElementById('report-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    <form class="config no-print" @submit.prevent="run">
      <div class="field">
        <label class="field-label" for="stun-input">{{ t.stunLabel }}</label>
        <p class="hint">{{ t.stunHint }}</p>
        <textarea
          id="stun-input"
          v-model="stunText"
          class="mono"
          rows="2"
          spellcheck="false"
          autocomplete="off"
          placeholder="stun:stun.l.google.com:19302"
          :disabled="running"
        ></textarea>
      </div>

      <div class="field">
        <span class="field-label">{{ t.turnLabel }} <span class="optional">{{ t.optional }}</span></span>
        <p class="hint">{{ t.turnHint }}</p>
        <div v-for="(row, index) in turnRows" :key="index" class="turn-row">
          <input
            v-model="row.urls"
            class="mono turn-url"
            type="text"
            spellcheck="false"
            autocomplete="off"
            placeholder="turn:turn.example.com:3478?transport=udp"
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
          <button class="btn btn-ghost btn-small" type="button" :disabled="running" @click="removeTurnRow(index)">
            {{ t.remove }}
          </button>
        </div>
        <button class="btn btn-ghost btn-small add-turn" type="button" :disabled="running" @click="addTurnRow">
          {{ t.addTurn }}
        </button>
      </div>

      <div class="field options">
        <label class="check">
          <input v-model="checkLoopback" type="checkbox" :disabled="running" />
          <span>{{ t.loopbackLabel }} <span class="hint-inline">{{ t.loopbackHint }}</span></span>
        </label>
        <label class="check">
          <input v-model="checkDevices" type="checkbox" :disabled="running" />
          <span>{{ t.devicesLabel }} <span class="hint-inline">{{ t.devicesHint }}</span></span>
        </label>
      </div>

      <div class="actions">
        <button class="btn btn-primary" type="submit" :disabled="running">
          {{ running ? t.running : report ? t.runAgain : t.runDiagnostic }}
        </button>
        <button v-if="running" class="btn btn-ghost" type="button" @click="cancel">{{ t.cancel }}</button>
        <span class="hint action-hint">{{ t.typicalRun }}</span>
      </div>
      <p class="hint privacy-line">{{ t.privacyLine }}</p>
    </form>

    <section v-if="showProgress" class="progress no-print" aria-live="polite" :aria-label="t.progressAria">
      <ul>
        <li v-for="row in progress" :key="row.stage" :class="row.status">
          <span class="dot" aria-hidden="true"></span>
          <span class="progress-label">{{ t.stages[row.stage] }}</span>
          <span class="state">{{ t.statusLabels[row.status] }}</span>
        </li>
      </ul>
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
  gap: 18px;
}

.config {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 22px 24px;
  display: grid;
  gap: 20px;
  box-shadow: var(--shadow);
}

.field {
  display: grid;
  gap: 6px;
}

.field-label {
  font-weight: 650;
  font-size: 15px;
}

.optional {
  font-weight: 500;
  font-size: 12px;
  color: var(--muted);
  background: var(--surface-2);
  border-radius: 999px;
  padding: 1px 8px;
  margin-left: 4px;
}

.hint {
  font-size: 13px;
  color: var(--muted);
}

.hint-inline {
  color: var(--muted);
  font-size: 12.5px;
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
  border-radius: 8px;
  padding: 9px 11px;
  outline: none;
  transition: border-color 0.12s ease, box-shadow 0.12s ease;
}

textarea {
  resize: vertical;
  min-height: 64px;
  line-height: 1.55;
}

textarea:focus,
input:focus {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 22%, transparent);
}

input:disabled,
textarea:disabled {
  opacity: 0.6;
}

.turn-row {
  display: grid;
  grid-template-columns: minmax(0, 2.2fr) minmax(0, 1fr) minmax(0, 1fr) auto;
  gap: 8px;
  align-items: center;
}

@media (max-width: 720px) {
  .turn-row {
    grid-template-columns: 1fr;
  }
}

.add-turn {
  justify-self: start;
}

.options {
  gap: 10px;
}

.check {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  font-size: 14.5px;
  cursor: pointer;
}

.check input {
  margin-top: 4px;
  width: 16px;
  height: 16px;
  accent-color: var(--accent);
  flex: none;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.action-hint {
  margin-left: 2px;
}

.privacy-line {
  margin-top: -8px;
}

.progress {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 14px 20px;
}

.progress ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}

.progress li {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--muted);
}

.progress .dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--border-strong);
  flex: none;
}

.progress li.running {
  color: var(--text);
  font-weight: 600;
}

.progress li.running .dot {
  background: var(--accent);
  animation: pulse 1s ease-in-out infinite;
}

.progress li.done .dot {
  background: var(--pass);
}

.progress li.skipped .dot {
  background: var(--skip);
}

.progress .state {
  margin-left: auto;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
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
  gap: 18px;
}

.report-wrap:empty {
  display: none;
}
</style>
