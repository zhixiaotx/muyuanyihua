<template>
  <view class="page-wrap">
    <view class="card">
      <view class="card-title">诊疗记录（图片在上 · 文字在下）</view>
      <input v-model="patientName" class="input-box" placeholder="患者姓名" style="margin-bottom: 12rpx;" />
      <view style="display: flex; gap: 16rpx; margin-bottom: 14rpx;">
        <view
          :class="visitType === '初诊' ? 'btn-primary' : 'btn-outline'"
          style="flex: 1; padding: 12rpx;"
          @tap="visitType = '初诊'"
        >初诊</view>
        <view
          :class="visitType === '复诊' ? 'btn-primary' : 'btn-outline'"
          style="flex: 1; padding: 12rpx;"
          @tap="visitType = '复诊'"
        >复诊</view>
      </view>

      <view class="btn-outline" style="margin-bottom: 14rpx;" @tap="handlePickImage">
        + 拍照 / 选择舌苔或检查单照片
      </view>

      <view v-if="images.length > 0" style="display: flex; flex-wrap: wrap; gap: 12rpx; margin-bottom: 14rpx;">
        <image
          v-for="(item, idx) in images"
          :key="item.id"
          :src="item.url"
          mode="aspectFill"
          style="width: 150rpx; height: 150rpx; border-radius: 12rpx;"
          @tap="previewImage(idx)"
        />
      </view>

      <textarea
        v-model="diagnosisText"
        class="textarea-box"
        placeholder="输入四诊信息、主诉、舌脉及辨证要点…"
      />
    </view>

    <view class="card">
      <view class="card-title">处方用药与医嘱</view>
      <textarea
        v-model="prescriptionText"
        class="textarea-box"
        placeholder="例如：桂枝10g 白芍10g 炙甘草6g 生姜9g 大枣4枚…"
      />
    </view>

    <view class="card">
      <view class="card-title">患者备注（服药注意 / 忌口 / 复诊提醒）</view>
      <textarea
        v-model="advice"
        class="textarea-box"
        placeholder="记录遗漏事项、煎服法、忌口及复诊时间…"
      />
      <view class="btn-primary" style="margin-top: 20rpx;" @tap="handleSaveVisit">
        保存本次医案
      </view>
    </view>
  </view>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import Taro, { useDidShow } from '@tarojs/taro';
import { resolveMediaAssetUrl, saveMediaAssetFromTempPath, saveVisit } from '../../utils/storage';

const patientName = ref('');
const visitType = ref<'初诊' | '复诊'>('初诊');
const diagnosisText = ref('');
const prescriptionText = ref('');
const advice = ref('');
const images = ref<Array<{ id: string; url: string }>>([]);

useDidShow(() => {
  const picked = Taro.getStorageSync('muyuan_active_patient_name');
  if (picked) {
    patientName.value = String(picked);
  }
});

const handlePickImage = async () => {
  try {
    const res = await Taro.chooseImage({
      count: 6,
      sizeType: ['compressed'],
      sourceType: ['camera', 'album'],
    });
    for (const filePath of res.tempFilePaths) {
      const assetId = await saveMediaAssetFromTempPath(filePath);
      images.value.push({ id: assetId, url: resolveMediaAssetUrl(assetId) });
    }
  } catch {
    // 用户取消选择时忽略
  }
};

const previewImage = (idx: number) => {
  Taro.previewImage({
    current: images.value[idx]?.url,
    urls: images.value.map((i) => i.url),
  });
};

const handleSaveVisit = () => {
  if (!patientName.value.trim()) {
    Taro.showToast({ title: '请先填写患者姓名', icon: 'none' });
    return;
  }
  const now = Date.now();
  const dateStr = new Date(now).toISOString().slice(0, 10);
  saveVisit({
    id: `v_${now}`,
    patientId: `p_${patientName.value.trim()}`,
    patientName: patientName.value.trim(),
    visitType: visitType.value,
    date: dateStr,
    diagnosisText: diagnosisText.value.trim(),
    prescriptionText: prescriptionText.value.trim(),
    advice: advice.value.trim(),
    imageHashes: images.value.map((i) => i.id),
    createdAt: now,
    updatedAt: now,
  });
  diagnosisText.value = '';
  prescriptionText.value = '';
  advice.value = '';
  images.value = [];
  Taro.showToast({ title: '医案已保存到本机', icon: 'success' });
};
</script>
