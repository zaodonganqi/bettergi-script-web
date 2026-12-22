<template>
  <span v-for="(step, index) in text.split(' → ')" :key="index" class="combat-text">
    <template v-for="(part, i) in combatTextParts(step)" :key="i">
      <kbd v-if="part.type === 'key'">{{ part.text }}</kbd>
      <time v-else-if="part.type === 'time'" class="duration" :datetime="`PT${part.seconds}S`"
            :aria-label="part.wait ? `等待 ${part.text}` : undefined">
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none"
             stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="8" cy="8" r="6.5"/>
          <path d="M8 4.2V8l2.6 1.6"/>
        </svg>
        {{ part.text }}
      </time>
      <template v-else>{{ part.text }}</template>
    </template>
  </span>
</template>

<script setup>
import {combatTextParts} from '@/utils/combatJson';

defineProps({text: {type: String, required: true}});
</script>

<style scoped>
.combat-text {
  min-width: 0;
}

kbd {
  display: inline-block;
  width: 21px;
  vertical-align: middle;
  text-align: center;
  color: var(--text-base);
  border: 1px solid var(--border-base);
  background: var(--bg-menu);
  border-radius: 4px;
  box-shadow: 0 1px var(--border-base);
  font: 600 13px/18px system-ui, sans-serif;
  transition: background-color var(--transition-fast), border-color var(--transition-fast);
}

kbd + kbd {
  margin-left: 2px;
}

.duration {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 20px;
  padding-inline: 4px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--text-base) 6%, var(--bg-menu));
  color: color-mix(in srgb, var(--text-base) 35%, var(--text-base2));
  vertical-align: middle;
  white-space: nowrap;
  font: 500 12px/1 system-ui, sans-serif;
  font-variant-numeric: tabular-nums;
  transition: background-color var(--transition-fast), color var(--transition-fast);
}

.duration svg {
  color: color-mix(in srgb, var(--color-primary) 65%, var(--text-base));
}
</style>
