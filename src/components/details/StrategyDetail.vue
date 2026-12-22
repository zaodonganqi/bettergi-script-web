<template>
  <div class="script-detail">
    <template v-if="script">
      <div class="detail-header">
        <div class="header-left">
          <div class="detail-title">{{ script.title }}</div>
          <div class="detail-meta">
            <template v-if="script.authors && Array.isArray(script.authors) && script.authors.length">
              <span class="detail-author">
                {{ $t('detail.author') }}
                <template v-for="(author, idx) in script.authors" :key="author.name">
                  <template v-if="author.link">
                    <a :href="author.link" class="author-link" target="_blank" rel="noopener noreferrer">
                      {{ author.name }}</a>
                  </template>
                  <template v-else>
                    <span>{{ author.name }}</span>
                  </template>
                  <span v-if="idx < script.authors.length - 1">{{ $t('common.comma') }}</span>
                </template>
              </span>
            </template>
            <span v-else class="detail-author">{{ $t('detail.noAuthor') }}</span>
          </div>
          <div class="detail-time">{{ script.lastUpdated }}</div>
        </div>
        <div class="header-right">
          <a-button type="primary" @click="jumpToGitHub(script)">
            {{ $t('action.jumpToGitHub') }}
          </a-button>
          <a-button type="primary" @click="mainStore.showCommentModal = true">
            {{ $t('action.comment') }}
          </a-button>
          <a-button type="primary" v-if="!script.isSubscribed" @click="handleSubscribe(script)">
            {{ $t('detail.subscribe') }}
          </a-button>
          <a-button type="primary" v-if="script.isSubscribed" @click="handleSubscribe(script)">
            {{ $t('detail.subscribeAgain') }}
          </a-button>
        </div>
      </div>
      <div ref="readme" class="detail-readme">
        <div v-if="description" class="desc-block">
          <div class="desc-title">{{ $t('detail.desc') }}</div>
          <div class="desc-content">{{ description }}</div>
          <div class="detail-tags">
            <div class="detail-tags-label">
              {{ $t('detail.roles') }}
            </div>
            <div class="detail-tags-list">
              <a-tag
                  v-for="tag in script.tags"
                  :key="tag"
                  class="item-tag"
              >
                {{ tag }}
              </a-tag>
            </div>
          </div>
        </div>
        <transition name="fade-slide-up">
          <div v-if="isLoadingTxt" class="readme-loading-indicator">
            <a-spin size="small"/>
            <span>{{ $t('detail.loadingStrategy') }}</span>
          </div>
        </transition>
        <transition name="fade-slide-up">
          <div v-if="loadTxtError" class="readme-loading-indicator">
            <a-button type="text" size="small" @click="retryLoadTxt">
              <template #icon>
                <ReloadOutlined/>
              </template>
            </a-button>
            <span>{{ $t('detail.strategyFailed') }}</span>
          </div>
        </transition>
        <CombatJsonView v-if="combatData" :key="script.path" :data="combatData"/>
        <div v-if="txtContent" class="txt-content-plain">{{ txtContent }}</div>
        <!-- 评论弹窗-->
        <Comment />
      </div>
    </template>
    <template v-else>
      <div class="detail-empty">{{ $t('detail.empty') }}</div>
    </template>
  </div>
</template>

<script setup>
import {computed, ref, shallowRef, watch} from 'vue';
import {useClipboard} from '@vueuse/core';
import {message as Message, Spin as ASpin} from 'ant-design-vue';
import {ReloadOutlined} from '@ant-design/icons-vue';
import {isCombatFile, parseCombatFile} from '@/utils/combatJson';
import {getRepoPath} from '@/utils/basePaths';
import { subscribePaths } from '@/utils/subscription';
import {useI18n} from 'vue-i18n';
import Comment from "@/components/items/Comment.vue";
import CombatJsonView from "@/components/details/CombatJsonView.vue";
import {jumpToGitHub} from "@/utils/actions.js";
import {useMainStore} from "@/stores/mainStore.js";

const {t: $t} = useI18n();

const mainStore = useMainStore();

// 获取script数据
const script = computed(() => mainStore.selectedScript);
const {copy} = useClipboard();
const isLoadingTxt = ref(false);
const loadTxtError = ref(false);
const txtContent = ref('');
const readme = ref(null);
const combatData = shallowRef(null);
const description = computed(() => script.value?.desc?.trim() ? script.value.desc : combatData.value?.description);

const isTxt404 = (path) => !!localStorage.getItem('txt404:' + path);
const setTxt404 = (path) => {
  if (path) localStorage.setItem('txt404:' + path, '1');
};

let pendingRequest;
const fetchTxtContent = async (path) => {
  txtContent.value = '';
  combatData.value = null;
  isLoadingTxt.value = false;
  loadTxtError.value = false;
  if (readme.value) readme.value.scrollTop = 0;
  // JSON 策略可能在索引之后才同步到本地，不能让一次 404 永久隐藏动作表。
  const combat = isCombatFile(path);
  if (!path || (!combat && isTxt404(path))) return;

  const request = new AbortController();
  pendingRequest = request;
  isLoadingTxt.value = true;
  let timeout;
  try {
    const relative = path.replace(/\\/g, '/');
    // 宿主 GetFile 也会进行 URL 解码，逐段编码以保留文件名中的 +、% 和 #。
    const file = combat ? relative.split('/').map(encodeURIComponent).join('/') : relative;
    let txt;
    if (mainStore.isModeSingle) {
      const bridge = chrome.webview.hostObjects.repoWebBridge;
      txt = await bridge.GetFile(file);
      if (txt === '404') {
        if (!combat) return setTxt404(path);
        throw new Error('Strategy not found');
      }
    } else {
      timeout = setTimeout(() => request.abort(), 8000);
      const url = /^https?:\/\//i.test(path) ? path : getRepoPath() + file;
      const response = await fetch(url, {signal: request.signal});
      if (response.status === 404 && !combat) return setTxt404(path);
      if (!response.ok) throw new Error('Load failed');
      txt = await response.text();
    }
    // WebView 的 GetFile 无法取消，切换策略后忽略上一次返回的正文。
    if (request !== pendingRequest) return;
    combatData.value = parseCombatFile(path, txt);
    if (!combatData.value) txtContent.value = txt;
  } catch {
    if (request === pendingRequest) loadTxtError.value = true;
  } finally {
    clearTimeout(timeout);
    if (request === pendingRequest) isLoadingTxt.value = false;
  }
};

const retryLoadTxt = () => {
  if (script.value && script.value.path) {
    fetchTxtContent(script.value.path);
  }
};

const handleSubscribe = async (item) => {
  if (!item.path) return;
  try {
    const result = await subscribePaths([item.path]);
    if (result.needsCopy) {
      await copy(result.url);
      Message.success($t('detail.subscribeSuccess', {name: item.name}));
    } else {
      mainStore.startPollingUserConfig();
    }
  } catch (error) {
    console.error('Subscribe failed:', error);
    Message.error($t('detail.subscribeFailedWithMsg', {msg: error.message}));
  }
};

watch(() => script.value?.path, (path, _, onCleanup) => {
  fetchTxtContent(path);
  onCleanup(() => {
    pendingRequest?.abort();
    pendingRequest = null;
  });
}, {immediate: true});
</script>

<style scoped>
.script-detail {
  height: 100%;
  background: var(--bg-container);
  position: relative;
  padding: 16px 10px 16px 10px;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.detail-header {
  margin-bottom: 8px;
  padding: 0 26px 2px 26px;
  border-bottom: 1px solid var(--border-base);
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-shrink: 0;
}

.header-left {
  flex: 1;
  min-width: 0;
  padding-right: 30px;
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-title {
  font-size: 20px;
  font-weight: 700;
  margin-bottom: 4px;
}

.detail-meta {
  color: var(--text-base3);
  font-size: 14px;
  margin-top: 10px;
  margin-bottom: 10px;
}

.detail-author {
  margin-right: 12px;
  color: var(--text-base2);
}

.detail-time {
  color: var(--text-base4);
  font-size: 13px;
  margin-bottom: 10px;
  word-break: break-word;
}

.detail-tags {
  margin-top: 18px;
}

.detail-tags-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-base2);
  margin-bottom: 10px;
  display: flex;
  align-items: center;
}

.detail-tags-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.item-tag {
  border-radius: 6px !important;
  font-size: 12px;
  background: var(--bg-item-selected);
  color: var(--color-primary);
  margin-right: 4px;
  padding: 0 8px;
  border: none !important;
}

.detail-empty {
  display: flex;
  justify-content: center;
  align-items: center;
  color: var(--text-base4);
  height: 100%;
  text-align: center;
}

.detail-readme {
  flex-grow: 1;
  overflow-y: auto;
  min-height: 100px;
  padding: 0px 16px 0px 10px;
  position: relative;
}

.readme-loading-indicator {
  position: absolute;
  top: 6px;
  right: 20px;
  display: flex;
  background: var(--bg-menu);
  align-items: center;
  gap: 8px;
  font-size: 12px;
  padding: 4px 8px;
  border-color: var(--bg-desc);
  border-radius: 4px;
  box-shadow: 0 1px 4px var(--bg-shadow-light);
  z-index: 10;
}

.author-link {
  text-decoration: underline;
  cursor: pointer;
  color: var(--color-primary);
}

.txt-content-plain {
  margin-top: 10px;
  font-size: 15px;
  white-space: pre-wrap;
  word-break: break-all;
}

.desc-block {
  margin-bottom: 20px;
  border: 1px solid var(--color-shadow);
  background: var(--bg-desc);
  border-radius: 8px;
  padding: 16px 20px;
  box-shadow: 0 2px 8px var(--bg-shadow-light);
  position: relative;
}

.desc-title {
  font-weight: 600;
  margin-bottom: 8px;
  font-size: 16px;
  color: var(--color-primary);
  display: flex;
  align-items: center;
}

.desc-title::before {
  content: '📝';
  margin-right: 8px;
  font-size: 14px;
}

.desc-content {
  font-size: 15px;
  line-height: 1.8;
  margin: 0;
  color: var(--text-base2);
  white-space: pre-line;
  word-break: break-word;
}
</style>
