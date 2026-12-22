<template>
  <section class="combat-view animate-fade-in">
    <div v-if="data.preActions.length" class="before">
      <strong>{{ t('detail.combatPreActions') }}</strong>
      <span v-for="(step, i) in data.preActions" :key="i" class="step">
        <CombatText :text="step"/>
      </span>
    </div>

    <div v-if="data.rows.length" class="action-list">
      <h3>
        {{ t('detail.combatTitle') }}
        <a-tooltip :title="t('detail.combatOrderHint')">
          <InfoCircleOutlined tabindex="0" :aria-label="t('detail.combatOrderHint')"/>
        </a-tooltip>
      </h3>

      <table ref="table" :aria-label="t('detail.combatTitle')">
        <colgroup>
          <col class="priority-col"/>
          <col class="role-col"/>
          <col class="condition-col"/>
          <col/>
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{{ t('detail.combatPriority') }}</th>
            <th scope="col">{{ t('detail.combatCharacter') }}</th>
            <th scope="col">{{ t('detail.combatCondition') }}</th>
            <th scope="col">{{ t('detail.combatAction') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in data.rows" :key="row.key" :data-row="row.key">
            <td class="priority">
              <span class="priority-label">{{ t('detail.combatPriority') }}</span>
              {{ row.priority }}
              <button v-if="row.isExtra" class="text-link jump" type="button"
                      :title="t('detail.combatExtra', {index: row.ownIndex})" @click="jumpToAction(row.id)">
                {{ t('detail.combatSameAction', {index: row.ownIndex}) }}
              </button>
            </td>
            <td>
              <div class="character" :class="{subtle: !row.character}">
                <img v-if="avatars.has(row.character)" :src="avatars.get(row.character)" alt="" loading="lazy"/>
                <UserOutlined v-else class="placeholder"/>
                {{ row.character || t('detail.combatCurrent') }}
              </div>
            </td>
            <td class="condition">
              <CombatText :text="row.conditionText || t('detail.combatAlways')"/>
            </td>
            <td class="action">
              <div v-if="row.ensureCast || (row.actionName && row.actionName !== row.character)"
                   class="action-meta" :class="{subtle: row.steps.length}">
                <span v-if="row.actionName && row.actionName !== row.character" class="action-name">{{ row.actionName }}</span>
                <span v-if="row.ensureCast" class="ensure" :title="t('detail.combatRetry')">
                  <CheckCircleOutlined/>{{ t('detail.combatEnsureCast') }}
                </span>
              </div>
              <span v-if="row.steps.length" class="sequence">
                <span v-for="(step, i) in row.steps" :key="i" class="step">
                  <CombatText :text="step"/>
                </span>
              </span>
              <span v-else-if="!row.actionName || row.actionName === row.character" class="subtle">—</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty">
      <InboxOutlined/>
      {{ t('detail.combatEmpty') }}
    </div>
  </section>
</template>

<script setup>
import {ref} from 'vue';
import CombatText from './CombatText.vue';
import {useI18n} from 'vue-i18n';
import {CheckCircleOutlined, InboxOutlined, InfoCircleOutlined, UserOutlined} from '@ant-design/icons-vue';

defineProps({
  data: {type: Object, required: true}
});
const {t} = useI18n();
const table = ref(null);

// 使用仓库内的缩略图，单文件版在离线环境也能显示。
const portraits = import.meta.glob('../../assets/roles/*.webp', {eager: true, import: 'default'});
const avatars = new Map(Object.entries(portraits).map(([path, url]) => [path.split('/').pop().slice(0, -5), url]));

function jumpToAction(id) {
  const target = table.value.querySelector(`[data-row="${id}-0"]`);
  target?.scrollIntoView({behavior: 'smooth', block: 'center'});
  target?.animate([{background: 'var(--bg-item-selected)'}, {background: 'transparent'}], {
    duration: 1600, easing: 'ease-in-out'
  });
}
</script>

<style scoped>
.combat-view {
  display: flex;
  flex-direction: column;
  container-type: inline-size;
  gap: 18px;
  color: var(--text-base);
  font-size: 14px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.text-link {
  border: 0;
  background: none;
  cursor: pointer;
  padding: 0;
  color: var(--color-primary);
  font-size: 13px;
  transition: color var(--transition-fast);
}

.text-link:hover {
  color: var(--color-hover);
  text-decoration: underline;
}

h3, .before, .character, .action-meta, .ensure {
  display: flex;
  align-items: center;
  gap: 8px;
}

.before, .action-meta {
  flex-wrap: wrap;
}

.before {
  gap: 4px 8px;
}

.before strong {
  margin-right: 8px;
}

h3 {
  margin: 0 0 12px;
  font-size: 16px;
  font-weight: 600;
}

h3 .anticon {
  font-size: 14px;
  color: var(--text-base3);
  cursor: help;
}

table {
  table-layout: fixed;
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
}

.priority-col {
  width: 70px;
}

.priority-label {
  display: none;
}

.role-col {
  width: 116px;
}

.condition-col {
  width: 30%;
}

th, td {
  padding: 12px 10px;
  text-align: left;
  vertical-align: middle;
  border-bottom: 1px solid var(--border-base);
}

th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--bg-menu);
  backdrop-filter: blur(14px);
  color: var(--text-base2);
  font-size: 13px;
  font-weight: 500;
  padding-block: 9px;
}

th:first-child {
  border-radius: 8px 0 0 0;
}

th:last-child {
  border-radius: 0 8px 0 0;
}

tbody tr {
  transition: background-color var(--transition-fast);
  scroll-margin-top: 48px;
}

tbody tr:hover {
  background: var(--bg-desc);
}

.priority, .subtle, .ensure {
  color: var(--text-base2);
  font-size: 13px;
}

.priority, th:first-child {
  text-align: center;
  font-variant-numeric: tabular-nums;
}

.jump {
  display: block;
  margin: 2px auto 0;
  font-size: 12px;
}

.character img, .placeholder {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--bg-menu);
  flex-shrink: 0;
}

.placeholder {
  display: grid;
  place-content: center;
  color: var(--text-base2);
}

.action-meta {
  gap: 2px 10px;
}

.action-meta.subtle {
  margin-bottom: 3px;
}

.ensure {
  gap: 4px;
  cursor: help;
  font-size: 12px;
}

.ensure .anticon {
  color: var(--color-primary);
}

.sequence {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 0;
}

.step {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  max-width: 100%;
  min-height: 22px;
}

.combat-view :deep(.step + .step > .combat-text:first-child)::before,
.combat-view :deep(.step > .combat-text + .combat-text)::before {
  content: '';
  display: inline-block;
  vertical-align: middle;
  width: 5px;
  height: 5px;
  flex-shrink: 0;
  margin: 0 5px 0 2px;
  border: solid var(--text-base3);
  border-width: 1px 1px 0 0;
  transform: rotate(45deg);
}

.empty {
  margin: auto;
  padding-block: 48px;
  text-align: center;
  color: var(--text-base2);
}

.empty .anticon {
  display: block;
  margin-bottom: 8px;
  font-size: 38px;
  color: var(--text-base3);
}

@container (max-width: 770px) {
  th, td {
    padding-inline: 6px;
  }

  .priority-col {
    width: 64px;
  }

  .role-col {
    width: 102px;
  }

  .character {
    gap: 6px;
  }
}

@container (max-width: 570px) {
  table, tbody {
    display: block;
  }

  colgroup, thead {
    display: none;
  }

  tr {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 6px;
    padding: 14px 0;
    border-top: 1px solid var(--border-base);
  }

  td {
    border: 0;
    padding: 0;
  }

  .priority {
    grid-column: 2;
    grid-row: 1;
    text-align: right;
  }

  .priority-label {
    display: inline;
  }

  .jump {
    display: inline;
    margin-left: 6px;
  }

  .condition, .action {
    grid-column: 1 / -1;
  }

  .condition {
    font-size: 13px;
    color: var(--text-base2);
  }
}
</style>
