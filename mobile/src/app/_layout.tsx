import { NativeTabs } from 'expo-router/native-tabs';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';

import { accountTabEnabled } from '../bridge';
import { colors } from '../colors';
import { TabBarVisibility } from '../WebTab';

export default function Layout() {
  const [visible, setVisible] = useState(false);

  return (
    <TabBarVisibility.Provider value={setVisible}>
      <StatusBar style="dark" />
      <NativeTabs
        hidden={!visible}
        backBehavior="initialRoute"
        tintColor={colors.primary}
        indicatorColor={colors.selected}
        backgroundColor={colors.canvas}
        iconColor={{ default: colors.muted, selected: colors.primary }}
        labelStyle={{ default: { color: colors.muted }, selected: { color: colors.primary } }}
      >
        <NativeTabs.Trigger name="index">
          <NativeTabs.Trigger.Icon sf="calendar" drawable="ic_tab_calendar" />
          <NativeTabs.Trigger.Label>달력</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="ddays">
          <NativeTabs.Trigger.Icon sf="list.bullet" drawable="ic_tab_ddays" />
          <NativeTabs.Trigger.Label>디데이</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="account" hidden={!accountTabEnabled}>
          <NativeTabs.Trigger.Icon sf="person" drawable="ic_tab_account" />
          <NativeTabs.Trigger.Label>내정보</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      </NativeTabs>
    </TabBarVisibility.Provider>
  );
}
