import { Redirect } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../colors';
import { nativeAuth } from '../native-auth';

export default function Account() {
  const auth = useSyncExternalStore(nativeAuth.subscribe, nativeAuth.current);
  if (auth.status !== 'signed-in') return <Redirect href="/" />;

  const { nickname, email } = auth.user;
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>내정보</Text>
        <View style={styles.profile}>
          <Image accessible={false} source={require('../../assets/notification-icon.png')} style={styles.rings} />
          <View style={styles.details}>
            <Text style={styles.name}>{nickname || email || '트링 사용자'}</Text>
            {nickname && email ? <Text style={styles.email}>{email}</Text> : null}
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={() => void nativeAuth.signOut(auth.sessionId)}
        >
          <Text style={styles.buttonLabel}>로그아웃</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 608, alignSelf: 'center', padding: 16, gap: 24 },
  title: { color: colors.text, fontSize: 24, fontWeight: '700' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 20, borderRadius: 20, backgroundColor: '#fff' },
  rings: { width: 48, height: 48, tintColor: colors.primary },
  details: { flex: 1, gap: 4 },
  name: { color: colors.text, fontSize: 18, fontWeight: '700' },
  email: { color: colors.muted, fontSize: 14 },
  button: {
    minHeight: 48, alignItems: 'center', justifyContent: 'center', padding: 12,
    borderRadius: 12, borderWidth: 1, borderColor: colors.muted, backgroundColor: '#fff',
  },
  pressed: { backgroundColor: colors.selected },
  buttonLabel: { color: colors.primary, fontSize: 16, fontWeight: '600' },
});
