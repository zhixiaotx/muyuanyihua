<template>
  <div class="min-h-[100dvh] bg-slate-50 text-slate-900">
    <header class="bg-emerald-800 text-white px-4 py-3 shadow-sm">
      <div class="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-bold tracking-tight">沐源医话 · Vue3 + Vite + Tauri</h1>
          <p class="text-xs text-emerald-100">
            共享根目录 src-tauri 原生 SQLite v2 + assets/ 去重存储引擎
          </p>
        </div>
        <span class="text-xs bg-emerald-900/70 border border-emerald-600 px-2.5 py-1 rounded-full">
          {{ info?.engineId || '初始化中…' }} (v{{ info?.schemaVersion || 2 }})
        </span>
      </div>
    </header>

    <main class="max-w-5xl mx-auto p-4 grid gap-4 md:grid-cols-2">
      <section class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <h2 class="text-base font-bold text-emerald-900 mb-3">快速新建患者档案</h2>
        <div class="space-y-2.5">
          <input
            v-model="form.name"
            placeholder="患者姓名（必填）"
            class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
          />
          <div class="grid grid-cols-2 gap-2">
            <select
              v-model="form.gender"
              class="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="男">男</option>
              <option value="女">女</option>
              <option value="未知">未知</option>
            </select>
            <input
              v-model="form.age"
              type="number"
              placeholder="年龄"
              class="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            v-model="form.phone"
            placeholder="联系电话（选填）"
            class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            v-model="form.allergy"
            placeholder="过敏史（选填）"
            class="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            class="w-full rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold py-2.5 transition"
            @click="handleAddPatient"
          >
            写入 SQLite / 本地档案库
          </button>
        </div>

        <div class="mt-4 pt-3 border-t border-slate-100 space-y-2">
          <button
            class="w-full rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-sm font-medium py-2 transition"
            @click="handleExportJson"
          >
            导出患者 JSON 备份（Tauri 直存下载/沐源医话）
          </button>
          <p v-if="notice" class="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {{ notice }}
          </p>
        </div>
      </section>

      <section class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
        <div class="flex items-center justify-between gap-2 mb-3">
          <h2 class="text-base font-bold text-emerald-900">在案患者（{{ filteredPatients.length }}）</h2>
          <input
            v-model="keyword"
            placeholder="搜索姓名/电话…"
            class="rounded-xl border border-slate-300 px-3 py-1.5 text-xs w-40"
          />
        </div>

        <div v-if="filteredPatients.length === 0" class="text-sm text-slate-400 py-10 text-center">
          暂无患者记录，在左侧新建后将实时同步写入 SQLite 数据库。
        </div>

        <ul v-else class="divide-y divide-slate-100">
          <li v-for="p in filteredPatients" :key="p.id" class="py-2.5 flex items-center justify-between">
            <div>
              <div class="font-semibold text-sm text-slate-800">
                {{ p.name }}
                <span class="text-xs text-slate-500 font-normal ml-1">{{ p.gender }} · {{ p.age }}岁</span>
              </div>
              <div class="text-xs text-slate-500 mt-0.5">
                {{ p.phone || '未填电话' }}
                <span v-if="p.allergy" class="text-amber-700 ml-2">过敏：{{ p.allergy }}</span>
              </div>
            </div>
            <span class="text-[11px] text-slate-400">{{ formatDate(p.updatedAt) }}</span>
          </li>
        </ul>

        <div v-if="info" class="mt-4 pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5 break-all">
          <div>数据库路径：{{ info.dbPath }}</div>
          <div>媒体目录：{{ info.assetsDir }}</div>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { storageBridge, type StorageInitInfo, type VuePatient } from './storageApi';

const info = ref<StorageInitInfo | null>(null);
const patients = ref<VuePatient[]>([]);
const keyword = ref('');
const notice = ref('');

const form = reactive({
  name: '',
  gender: '女',
  age: '32',
  phone: '',
  allergy: '',
});

const reload = async () => {
  info.value = await storageBridge.init();
  patients.value = await storageBridge.listPatients();
};

onMounted(reload);

const filteredPatients = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  if (!kw) return patients.value;
  return patients.value.filter(
    (p) => p.name.toLowerCase().includes(kw) || p.phone.toLowerCase().includes(kw)
  );
});

const handleAddPatient = async () => {
  if (!form.name.trim()) {
    notice.value = '请先输入患者姓名';
    return;
  }
  await storageBridge.savePatient({
    id: `p_${Date.now()}`,
    name: form.name.trim(),
    gender: form.gender,
    age: Number(form.age) || 0,
    phone: form.phone.trim(),
    allergy: form.allergy.trim(),
    updatedAt: Date.now(),
  });
  form.name = '';
  form.phone = '';
  form.allergy = '';
  await reload();
  notice.value = '已保存患者档案！';
};

const handleExportJson = async () => {
  const jsonText = JSON.stringify({ exportedAt: Date.now(), patients: patients.value }, null, 2);
  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const filename = `沐源医话_Vue3备份_${stamp}.json`;

  if (storageBridge.isNativeTauri()) {
    const b64 = btoa(unescape(encodeURIComponent(jsonText)));
    const savedPath = await storageBridge.exportToUserDir(filename, b64);
    notice.value = savedPath ? `已通过 Tauri 原生保存至：${savedPath}` : '导出完成';
    return;
  }

  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  notice.value = `已触发浏览器下载：${filename}`;
};

const formatDate = (ts: number) => (ts ? new Date(ts).toISOString().slice(0, 10) : '');
</script>
