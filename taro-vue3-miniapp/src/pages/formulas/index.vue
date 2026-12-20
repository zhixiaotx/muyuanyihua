<template>
  <view class="page-wrap">
    <view class="card">
      <view class="card-title">新增自拟方 / 临床验方</view>
      <input v-model="form.name" class="input-box" placeholder="方剂名称（如：加味桂枝汤）" style="margin-bottom: 12rpx;" />
      <input v-model="form.category" class="input-box" placeholder="分类（如：解表剂 / 自拟方）" style="margin-bottom: 12rpx;" />
      <textarea v-model="form.composition" class="textarea-box" placeholder="药物组成与剂量…" style="margin-bottom: 12rpx;" />
      <textarea v-model="form.indications" class="textarea-box" placeholder="主治功效与注意事项…" />
      <view class="btn-primary" style="margin-top: 16rpx;" @tap="handleSaveFormula">保存到本地方剂库</view>
    </view>

    <view class="card">
      <view class="card-title">本地方剂参考库（{{ formulas.length }}）</view>
      <view v-for="f in formulas" :key="f.id" style="padding: 18rpx 0; border-bottom: 1rpx solid #f1f5f9;">
        <view style="font-size: 30rpx; font-weight: 700; color: #064e3b;">
          {{ f.name }}
          <text class="muted" style="margin-left: 10rpx;">[{{ f.category || '自拟方' }}]</text>
        </view>
        <view style="font-size: 26rpx; color: #334155; margin-top: 6rpx;">{{ f.composition }}</view>
        <view v-if="f.indications" class="muted" style="margin-top: 6rpx;">主治：{{ f.indications }}</view>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue';
import Taro, { useDidShow } from '@tarojs/taro';
import type { MiniFormula } from '../../types/ehr';
import { listCustomFormulas, saveCustomFormula } from '../../utils/storage';

const BUILTIN_PREVIEW: MiniFormula[] = [
  {
    id: 'builtin_guizhi',
    name: '桂枝汤',
    category: '伤寒论 · 解表剂',
    composition: '桂枝9g、芍药9g、甘草6g(炙)、生姜9g、大枣12枚',
    indications: '外感风寒表虚证（发热、汗出、恶风、脉浮缓）',
    source: '《伤寒论》',
    updatedAt: 0,
  },
  {
    id: 'builtin_xiaochaihu',
    name: '小柴胡汤',
    category: '伤寒论 · 和解剂',
    composition: '柴胡24g、黄芩9g、人参9g、半夏9g、甘草9g(炙)、生姜9g、大枣12枚',
    indications: '少阳病证（往来寒热、胸胁苦满、默默不欲饮食、心烦喜呕）',
    source: '《伤寒论》',
    updatedAt: 0,
  },
];

const formulas = ref<MiniFormula[]>([]);
const form = reactive({
  name: '',
  category: '自拟方',
  composition: '',
  indications: '',
});

const reload = () => {
  formulas.value = [...listCustomFormulas(), ...BUILTIN_PREVIEW];
};

useDidShow(reload);

const handleSaveFormula = () => {
  if (!form.name.trim() || !form.composition.trim()) {
    Taro.showToast({ title: '请填写方名与组成', icon: 'none' });
    return;
  }
  saveCustomFormula({
    id: `f_${Date.now()}`,
    name: form.name.trim(),
    category: form.category.trim() || '自拟方',
    composition: form.composition.trim(),
    indications: form.indications.trim(),
    source: '自拟方',
    isCustom: true,
    updatedAt: Date.now(),
  });
  form.name = '';
  form.composition = '';
  form.indications = '';
  reload();
  Taro.showToast({ title: '方剂已保存', icon: 'success' });
};
</script>
