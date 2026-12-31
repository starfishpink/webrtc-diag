<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ReportCompare from './ReportCompare.vue';
import ReportView from './ReportView.vue';
import { uiStrings } from '../i18n/ui';
import type { Locale } from '../lib/normalize/types';
import { decodeShare, peerHashOf, stripPeerHash, type DecodeResult } from '../lib/report/share';
import { withBase } from '../lib/url';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => uiStrings(props.locale).shared);
const runHref = computed(() => withBase(props.locale === 'zh' ? '/zh/#run' : '/#run'));
const outcome = ref<DecodeResult | null>(null);

const STATE_ICONS = {
  empty: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/>',
  version: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  damaged: '<path d="M12 4.5 21 19H3z"/><path d="M12 10.5v3.5"/><circle cx="12" cy="16.4" r=".5"/>',
} as const;

const state = computed(() => {
  const o = outcome.value;
  if (!o || o.ok) return null;
  if (o.reason === 'empty') {
    return { path: STATE_ICONS.empty, title: t.value.emptyTitle, body: t.value.emptyBody, action: t.value.runDiagnostic };
  }
  if (o.reason === 'unsupported-version') {
    return { path: STATE_ICONS.version, title: t.value.unsupportedTitle, body: t.value.unsupportedBody, action: t.value.runNew };
  }
  return { path: STATE_ICONS.damaged, title: t.value.damagedTitle, body: t.value.damagedBody, action: t.value.runNew };
});

/** Share link of the base report: the current URL without any `&peer=` part. */
const baseShareUrl = computed(() => {
  if (!outcome.value?.ok) return undefined;
  const base = stripPeerHash(window.location.hash);
  if (!/^v=\d+&d=/.test(base)) return undefined;
  return `${window.location.origin}${window.location.pathname}${window.location.search}#${base}`;
});

const peerHash = computed(() => {
  if (!outcome.value?.ok) return undefined;
  return peerHashOf(window.location.hash) ?? undefined;
});

/** Decodes the link in the reader's language; the language switch reloads this page with the same hash. */
function load(): void {
  outcome.value = decodeShare(window.location.hash, props.locale);
}

onMounted(() => {
  load();
  window.addEventListener('hashchange', load);
});

watch(() => props.locale, load);

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', load);
});
</script>

<template>
  <div class="shared">
    <template v-if="outcome?.ok">
      <div class="share-banner no-print">
        <span class="banner-pill">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
            <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" />
          </svg>
          {{ t.bannerLabel }}
        </span>
        <a class="btn btn-ghost btn-small" :href="runHref">
          {{ t.runOwn }}
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m0 0-5-5m5 5-5 5" /></svg>
        </a>
      </div>
      <ReportView :report="outcome.report" :locale="props.locale" />
      <ReportCompare
        :key="outcome.report.generatedAt + (outcome.peer ? outcome.peer.generatedAt : '')"
        :base-report="outcome.report"
        :locale="props.locale"
        :share-url="baseShareUrl"
        :initial-peer="outcome.peer"
        :initial-peer-hash="peerHash"
      />
    </template>

    <section v-else-if="state" class="state-card">
      <span class="state-icon" aria-hidden="true">
        <svg class="icon" viewBox="0 0 24 24" v-html="state.path"></svg>
      </span>
      <div class="state-copy">
        <h2>{{ state.title }}</h2>
        <p>{{ state.body }}</p>
      </div>
      <a class="btn btn-primary" :href="runHref">{{ state.action }}</a>
    </section>
  </div>
</template>

<style scoped>
.shared {
  padding: 28px 0 24px;
  display: grid;
  gap: 16px;
}

.share-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.banner-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  font-weight: 650;
  letter-spacing: 0.03em;
  color: var(--accent);
  background: var(--accent-soft);
  border-radius: 999px;
  padding: 5px 12px;
}

.banner-pill .icon {
  width: 14px;
  height: 14px;
}

.state-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 30px 28px;
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 16px;
  row-gap: 16px;
  align-items: start;
  max-width: 640px;
  box-shadow: var(--shadow);
}

.state-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-2);
  color: var(--muted);
}

.state-icon .icon {
  width: 22px;
  height: 22px;
}

.state-copy h2 {
  font-size: 20px;
  letter-spacing: -0.02em;
}

.state-copy p {
  margin-top: 6px;
  color: var(--muted);
  font-size: 14.5px;
}

.state-card .btn {
  grid-column: 1 / -1;
  justify-self: start;
}
</style>
