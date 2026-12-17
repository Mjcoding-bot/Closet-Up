import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_500Medium,
  PlayfairDisplay_500Medium_Italic,
  PlayfairDisplay_600SemiBold,
} from '@expo-google-fonts/playfair-display';
import {
  Poppins_300Light,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
} from '@expo-google-fonts/poppins';
import {
  SourceCodePro_400Regular,
  SourceCodePro_500Medium,
} from '@expo-google-fonts/source-code-pro';
import { useFonts } from 'expo-font';

export function useAtelierFonts(): [boolean, Error | null] {
  return useFonts({
    ...MaterialCommunityIcons.font,
    PlayfairDisplay_400Regular,
    PlayfairDisplay_500Medium,
    PlayfairDisplay_500Medium_Italic,
    PlayfairDisplay_600SemiBold,
    Poppins_300Light,
    Poppins_400Regular,
    Poppins_500Medium,
    Poppins_600SemiBold,
    SourceCodePro_400Regular,
    SourceCodePro_500Medium,
  });
}
