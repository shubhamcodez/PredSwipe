import React from 'react';
import SwipeArena from './SwipeArena';

/**
 * Backward-compatible re-export / adapter mapping legacy `SwipeInterface` props to `SwipeArena`.
 */
export default function SwipeInterface(props) {
  const activeCat =
    typeof props.category === 'string'
      ? props.category
      : props.category?.id || props.activeCategory || 'trending';

  return <SwipeArena {...props} activeCategory={activeCat} />;
}
