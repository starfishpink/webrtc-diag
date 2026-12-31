<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import ReportCompare from './ReportCompare.vue';
import ReportView from './ReportView.vue';
import { uiStrings } from '../i18n/ui';
import type { Locale } from '../lib/normalize/types';
import { decodeShare, type DecodeResult } from '../lib/report/share';
import { withBase } from '../lib/url';

const props = defineProps<{ locale: Locale }>();
const t = computed(() => uiStrings(props.locale).shared);
const runHref = computed(() => withBase('/#run'));
const outcome = ref<DecodeResult | null>(null);

function load(): void {
  outcome.value = decodeShare(window.location.hash);
}

onMounted(() => {
  load();
  window.addEventListener('hashchange', load);
});

onBeforeUnmount(() => {
  window.removeEventListener('hashchange', load);
});
</script>

<template>
  <div class="shared">
    <template v-if="outcome?.ok">
      <p class="shared-note no-print">
        {{ t.viewingNote }} <a :href="runHref">{{ t.runOwn }}</a>
      </p>
      <ReportView :report="outcome.report" :locale="props.locale" />
      <ReportCompare :base-report="outcome.report" :locale="props.locale" />
    </template>

    <section v-else-if="outcome?.reason === 'empty'" class="empty-state">
      <h2>{{ t.emptyTitle }}</h2>
      <p>{{ t.emptyBody }}</p>
      <a class="btn btn-primary" :href="runHref">{{ t.runDiagnostic }}</a>
    </section>

    <section v-else-if="outcome?.reason === 'unsupported-version'" class="empty-state">
      <h2>{{ t.unsupportedTitle }}</h2>
      <p>{{ t.unsupportedBody }}</p>
      <a class="btn btn-primary" :href="runHref">{{ t.runNew }}</a>
    </section>

    <section v-else-if="outcome?.reason === 'damaged'" class="empty-state">
      <h2>{{ t.damagedTitle }}</h2>
      <p>{{ t.damagedBody }}</p>
      <a class="btn btn-primary" :href="runHref">{{ t.runNew }}</a>
    </section>
  </div>
</template>

<style scoped>
.shared {
  padding: 36px 0 24px;
  display: grid;
  gap: 14px;
}

.shared-note {
  font-size: 14px;
  color: var(--muted);
}

.empty-state {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 32px 28px;
  display: grid;
  gap: 12px;
  max-width: 620px;
  box-shadow: var(--shadow);
}

.empty-state h2 {
  font-size: 22px;
}

.empty-state p {
  color: var(--muted);
  font-size: 15px;
}

.empty-state .btn {
  justify-self: start;
  margin-top: 4px;
}
</style>
