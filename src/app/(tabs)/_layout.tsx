import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fontFamilies } from '@/theme/tokens';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPadding = Math.max(
    insets.bottom,
    Platform.OS === 'ios' ? 16 : Platform.OS === 'web' ? 12 : 10
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.outline,
        tabBarStyle: [
          styles.tabBar,
          {
            height: 68 + bottomPadding,
            paddingBottom: bottomPadding,
          },
        ],
        tabBarItemStyle: styles.tabItem,
        tabBarIconStyle: styles.tabIcon,
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'home-variant' : 'home-variant-outline'}
              size={20}
              color={focused ? colors.primary : colors.outline}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="closet"
        options={{
          title: 'My Closet',
          tabBarIcon: ({ focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'wardrobe' : 'wardrobe-outline'}
              size={20}
              color={focused ? colors.primary : colors.outline}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: 'Outfits',
          tabBarIcon: ({ focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'layers' : 'layers-outline'}
              size={20}
              color={focused ? colors.primary : colors.outline}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ focused }) => (
            <MaterialCommunityIcons
              name={focused ? 'account' : 'account-outline'}
              size={20}
              color={focused ? colors.primary : colors.outline}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surfaceContainerLow,
    borderTopWidth: 1,
    borderTopColor: colors.outlineVariant,
    paddingTop: 6,
    elevation: 0,
    shadowOpacity: 0,
  },
  tabItem: {
    height: 54,
    paddingVertical: 2,
    justifyContent: 'center',
  },
  tabIcon: {
    height: 22,
    marginBottom: 0,
  },
  tabLabel: {
    fontFamily: fontFamilies.bodyMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.2,
    marginTop: 2,
    paddingBottom: 2,
  },
});
