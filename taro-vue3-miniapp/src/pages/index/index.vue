<template>
  <view class="page-wrap">
    <view class="card" style="background: linear-gradient(135deg, #065f46, #047857); color: #fff; border: none;">
      <view style="font-size: 38rpx; font-weight: 700;">沐源医话 · 随身医案</view>
      <view style="font-size: 24rpx; opacity: 0.9; margin-top: 8rpx;">
        Taro Vue3 一份代码输出微信小程序 + H5（本地沙盒私密存储）
      </view>
      <view style="display: flex; justify-content: space-between; margin-top: 20rpx; font-size: 26rpx;">
        <text>患者 {{ patients.length }} 人</text>
        <text>医案 {{ visitsCount }} 条</text>
        <text>自定义方 {{ formulasCount }} 首</text>
      </view>
    </view>

    <view class="card">
      <input
        v-model="keyword"
        class="input-box"
        placeholder="输入姓名 / 手机号快速检索患者…"
      />
      <view style="margin-top: 16rpx; display: flex; gap: 16rpx;">
        <view class="btn-primary" style="flex: 1;" @tap="showCreate = !showCreate">
          {{ showCreate ? '收起建档' : '+ 新建患者' }}
        </view>
        <view class="btn-outline" style="flex: 1;" @tap="goConsult()">
          直接开方
        </view>
      </view>
    </view>

    <view v-if="showCreate" class="card">
      <view class="card-title">快速新建患者档案</view>
      <input v-model="form.name" class="input-box" placeholder="患者姓名（必填）" style="margin-bottom: 12rpx;" />
      <input v-model="form.age" type="number" class="input-box" placeholder="年龄" style="margin-bottom: 12rpx;" />
      <input v-model="form.phone" class="input-box" placeholder="手机号（选填）" style="margin-bottom: 12rpx;" />
      <input v-model="form.allergy" class="input-box" placeholder="过敏史（选填）" style="margin-bottom: 16rpx;" />
      <view class="btn-primary" @tap="handleCreatePatient">保存患者档案</view>
    </view>

    <view class="card">
      <view class="card-title">患者档案列表（{{ filteredPatients.length }}）</view>
      <view v-if="filteredPatients.length === 0" class="muted" style="padding: 32rpx 0; text-align: center;">
        暂无匹配患者，点击上方“+ 新建患者”即可建档
      </view>
      <view
        v-for="p in filteredPatients"
        :key="p.id"
        style="display: flex; justify-content: space-between; align-items: center; padding: 20rpx 0; border-bottom: 1rpx solid #f1f5f9;"
        @tap="goConsult(p.name)"
      >
        <view>
          <view style="font-size: 30rpx; font-weight: 600; color: #0f172a;">
            {{ p.name }}
            <text class="muted" style="margin-left: 12rpx;">{{ p.gender }} · {{ p.age }}岁</text>
          </view>
          <view v-if="p.phone || p.allergy" class="muted" style="margin-top: 6rpx;">
            {{ p.phone || '' }} {{ p.allergy ? `过敏：${p.allergy}` : '' }}
          </view>
        </view>
        <text style="color: #065f46; font-size: 26rpx; font-weight: 600;">去开方 ›</text>
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import Taro, { useDidShow } from '@tarojs/taro';
import type { MiniPatient } from '../../types/ehr';
import { listCustomFormulas, listPatients, listVisits, savePatient } from '../../utils/storage';

const patients = ref<MiniPatient[]>([]);
const visitsCount = ref(0);
const formulasCount = ref(0);
const keyword = ref('');
const showCreate = ref(false);

const form = reactive({
  name: '',
  age: '35',
  phone: '',
  allergy: '',
});

const reload = () => {
  patients.value = listPatients();
  visitsCount.value = listVisits().length;
  formulasCount.value = listCustomFormulas().length;
};

useDidShow(reload);

const filteredPatients = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return patients.value;
  return patients.value.filter(
    (p) =>
      p.name.toLowerCase().includes(kw) ||
      (p.phone || '').toLowerCase().includes(kw)
  );
});

const handleCreatePatient = () => {
  const name = form.name.trim();
  if (!name) {
    Taro.showToast({ title: '请输入患者姓名', icon: 'none' });
    return;
  }
  const now = Date.now();
  savePatient({
    id: `p_${now}`,
    name,
    gender: '未知',
    age: Number(form.age) || 0,
    phone: form.phone.trim(),
    allergy: form.allergy.trim(),
    createdAt: now,
    updatedAt: now,
  });
  form.name = '';
  form.phone = '';
  form.allergy = '';
  showCreate.value = false;
  reload();
  Taro.showToast({ title: '建档成功', icon: 'success' });
};

const goConsult = (name?: string) => {
  if (name) {
    Taro.setStorageSync('muyuan_active_patient_name', name);
  }
  Taro.switchTab({ url: '/pages/consult/index' });
};
</script>
