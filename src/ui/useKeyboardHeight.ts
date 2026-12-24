import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform, type KeyboardEvent } from 'react-native';

/**
 * Height of the on-screen keyboard (0 when hidden). Used to lift a bottom action bar
 * above the keyboard. KeyboardAvoidingView miscalculates inside an iOS sheet modal,
 * whose frame does not start at the top of the screen; the sheet's bottom edge does
 * sit on the screen's bottom edge, so the keyboard height is the exact offset.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    // Move together with the keyboard instead of jumping (iOS reports its animation).
    const animate = (e: KeyboardEvent) => {
      if (Platform.OS === 'ios' && e.duration) {
        LayoutAnimation.configureNext({ duration: e.duration, update: { type: LayoutAnimation.Types.keyboard } });
      }
    };
    const show = Keyboard.addListener(showEvent, (e) => {
      animate(e);
      setHeight(e.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, (e) => {
      animate(e);
      setHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
