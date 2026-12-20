<template>
  <view class="page-wrap">
    <view class="card">
      <view class="card-title">当前本地存储引擎状态</view>
      <view style="font-size: 26rpx; color: #065f46; font-weight: 600; margin-bottom: 12rpx;">
        {{ stats.env }}
      </view>
      <view class="muted">患者档案：{{ stats.patients }} 人</view>
      <view class="muted">医案记录：{{ stats.visits }} 条</view>
      <view class="muted">自拟方剂：{{ stats.customFormulas }} 首</view>
      <view class="muted">独立媒体资产：{{ stats.assets }} 项</view>
    </view>

    <view class="card">
      <view class="card-title">导出 / 导入 JSON 清单备份</view>
      <view class="btn-primary" style="margin-bottom: 14rpx;" @tap="handleExportCopy">
        导出 JSON 并复制到剪贴板
      </view>
      <textarea
        v-model="importText"
        class="textarea-box"
        placeholder="粘贴 JSON 备份文本后点击下方按钮恢复…"
        style="margin-bottom: 14rpx;"
      />
      <view class="btn-outline" @tap="handleImport">从 JSON 文本恢复数据</view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import Taro, { useDidShow } from '@tarojs/taro';
import { exportBundleJson, getStorageStats, importBundleJson } from '../../utils/storage';

const stats = reactive({
  env: '',
  patients: 0,
  visits: 0,
  customFormulas: 0,
  assets: 0,
});

const importText = ref('');

const reload = () => {
  Object.assign(stats, getStorageStats());
};

useDidShow(reload);

const handleExportCopy = () => {
  const json = exportBundleJson();
  importText.value = json;
  Taro.setClipboardData({
    data: json,
    success: () => {
      Taro.showToast({ title: '已复制备份 JSON', icon: 'success' });
    },
  });
};

const handleImport = () => {
  if (!importText.value.trim()) {
    Taro.showToast({ title: '请先粘贴 JSON 备份', icon: 'none' });
    return;
  }
  try {
    const res = importBundleJson(importText.value);
    reload();
    Taro.showToast({
      title: `恢复成功：${res.patients}人/${res.visits}案/${res.formulas}方`,
      icon: 'success',
    });
  } catch {
    Taro.showToast({ title: 'JSON 格式错误，请检查', icon: 'none' });
  }
};
</script>
