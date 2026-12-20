export default defineAppConfig({
  pages: [
    'pages/index/index',
    'pages/consult/index',
    'pages/formulas/index',
    'pages/backup/index',
  ],
  window: {
    backgroundTextStyle: 'light',
    navigationBarBackgroundColor: '#065f46',
    navigationBarTitleText: '沐源医话',
    navigationBarTextStyle: 'white',
    backgroundColor: '#f5f7f6',
  },
  tabBar: {
    color: '#64748b',
    selectedColor: '#065f46',
    backgroundColor: '#ffffff',
    borderStyle: 'black',
    list: [
      {
        pagePath: 'pages/index/index',
        text: '档案检索',
      },
      {
        pagePath: 'pages/consult/index',
        text: '开方看诊',
      },
      {
        pagePath: 'pages/formulas/index',
        text: '经典方剂',
      },
      {
        pagePath: 'pages/backup/index',
        text: '备份同步',
      },
    ],
  },
});
