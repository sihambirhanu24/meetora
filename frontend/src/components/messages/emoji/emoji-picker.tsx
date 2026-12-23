'use client'

/**
 * PHASE 3: INTERACTIVE EMOJI PICKER
 * 
 * Features:
 * - Searchable emoji picker with categories
 * - Recently used emojis (localStorage persistence)
 * - Category navigation (Smileys, People, Nature, Food, etc.)
 * - Click to insert emoji
 * - Premium brand colors styling
 * - Smooth animations
 */

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Smile,
  Users,
  Coffee,
  Plane,
  Heart,
  Clock,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

// Emoji data organized by category
const EMOJI_CATEGORIES = [
  {
    id: 'recent',
    name: 'Recently Used',
    icon: Clock,
    emojis: [], // Will be populated from localStorage
  },
  {
    id: 'smileys',
    name: 'Smileys & Emotion',
    icon: Smile,
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃',
      '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙',
      '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔',
      '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥',
      '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮',
      '🤧', '🥵', '🥶', '🥴', '😵', '🤯', '🤠', '🥳', '😎', '🤓',
      '🧐', '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺',
      '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣',
      '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠', '🤬', '😈',
      '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾',
      '🤖', '😺', '😸', '😹', '😻', '😼', '😽', '🙀', '😿', '😾',
    ],
  },
  {
    id: 'people',
    name: 'People & Body',
    icon: Users,
    emojis: [
      '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟',
      '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '👍', '👎',
      '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏',
      '✍️', '💅', '🤳', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻',
      '👃', '🧠', '🦷', '🦴', '👀', '👁️', '👅', '👄', '💋', '🩸',
      '👶', '👧', '🧒', '👦', '👩', '🧑', '👨', '👩‍🦱', '👨‍🦱', '👩‍🦰',
      '👨‍🦰', '👱‍♀️', '👱‍♂️', '👩‍🦳', '👨‍🦳', '👩‍🦲', '👨‍🦲', '🧔', '👵', '🧓',
      '👴', '👲', '👳‍♀️', '👳‍♂️', '🧕', '👮‍♀️', '👮‍♂️', '👷‍♀️', '👷‍♂️', '💂‍♀️',
    ],
  },
  {
    id: 'nature',
    name: 'Animals & Nature',
    icon: Sparkles,
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯',
      '🦁', '🐮', '🐷', '🐽', '🐸', '🐵', '🙈', '🙉', '🙊', '🐒',
      '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇',
      '🐺', '🐗', '🐴', '🦄', '🐝', '🐛', '🦋', '🐌', '🐞', '🐜',
      '🦟', '🦗', '🕷️', '🕸️', '🦂', '🐢', '🐍', '🦎', '🦖', '🦕',
      '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳',
      '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍', '🦧', '🐘', '🦛',
      '🦏', '🐪', '🐫', '🦒', '🦘', '🐃', '🐂', '🐄', '🐎', '🐖',
      '🐏', '🐑', '🦙', '🐐', '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈',
      '🐓', '🦃', '🦚', '🦜', '🦢', '🦩', '🕊️', '🐇', '🦝', '🦨',
    ],
  },
  {
    id: 'food',
    name: 'Food & Drink',
    icon: Coffee,
    emojis: [
      '🍏', '🍎', '🍐', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🍈',
      '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦',
      '🥬', '🥒', '🌶️', '🌽', '🥕', '🧄', '🧅', '🥔', '🍠', '🥐',
      '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳', '🧈', '🥞', '🧇',
      '🥓', '🥩', '🍗', '🍖', '🦴', '🌭', '🍔', '🍟', '🍕', '🥪',
      '🥙', '🧆', '🌮', '🌯', '🥗', '🥘', '🥫', '🍝', '🍜', '🍲',
      '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥',
      '🥠', '🥮', '🍢', '🍡', '🍧', '🍨', '🍦', '🥧', '🧁', '🍰',
      '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰', '🥜',
      '🍯', '🥛', '🍼', '☕', '🍵', '🧃', '🥤', '🍶', '🍺', '🍻',
    ],
  },
  {
    id: 'travel',
    name: 'Travel & Places',
    icon: Plane,
    emojis: [
      '🚗', '🚕', '🚙', '🚌', '🚎', '🏎️', '🚓', '🚑', '🚒', '🚐',
      '🚚', '🚛', '🚜', '🦯', '🦽', '🦼', '🛴', '🚲', '🛵', '🏍️',
      '🛺', '🚨', '🚔', '🚍', '🚘', '🚖', '🚡', '🚠', '🚟', '🚃',
      '🚋', '🚞', '🚝', '🚄', '🚅', '🚈', '🚂', '🚆', '🚇', '🚊',
      '🚉', '✈️', '🛫', '🛬', '🛩️', '💺', '🛰️', '🚀', '🛸', '🚁',
      '🛶', '⛵', '🚤', '🛥️', '🛳️', '⛴️', '🚢', '⚓', '⛽', '🚧',
      '🚦', '🚥', '🚏', '🗺️', '🗿', '🗽', '🗼', '🏰', '🏯', '🏟️',
      '🎡', '🎢', '🎠', '⛲', '⛱️', '🏖️', '🏝️', '🏜️', '🌋', '⛰️',
      '🏔️', '🗻', '🏕️', '⛺', '🏠', '🏡', '🏘️', '🏚️', '🏗️', '🏭',
      '🏢', '🏬', '🏣', '🏤', '🏥', '🏦', '🏨', '🏪', '🏫', '🏩',
    ],
  },
  {
    id: 'objects',
    name: 'Objects',
    icon: Heart,
    emojis: [
      '⌚', '📱', '📲', '💻', '⌨️', '🖥️', '🖨️', '🖱️', '🖲️', '🕹️',
      '🗜️', '💽', '💾', '💿', '📀', '📼', '📷', '📸', '📹', '🎥',
      '📽️', '🎞️', '📞', '☎️', '📟', '📠', '📺', '📻', '🎙️', '🎚️',
      '🎛️', '🧭', '⏱️', '⏲️', '⏰', '🕰️', '⌛', '⏳', '📡', '🔋',
      '🔌', '💡', '🔦', '🕯️', '🧯', '🛢️', '💸', '💵', '💴', '💶',
      '💷', '💰', '💳', '💎', '⚖️', '🧰', '🔧', '🔨', '⚒️', '🛠️',
      '⛏️', '🔩', '⚙️', '🧱', '⛓️', '🧲', '🔫', '💣', '🧨', '🔪',
      '🗡️', '⚔️', '🛡️', '🚬', '⚰️', '⚱️', '🏺', '🔮', '📿', '🧿',
      '💈', '⚗️', '🔭', '🔬', '🕳️', '💊', '💉', '🩹', '🩺', '🌡️',
      '🧬', '🦠', '🧫', '🧪', '🌡️', '🧹', '🧺', '🧻', '🚽', '🚰',
    ],
  },
]

const STORAGE_KEY = 'meetora_recent_emojis'
const MAX_RECENT = 30

interface EmojiPickerProps {
  onSelect: (emoji: string) => void
  onClose?: () => void
}

export function EmojiPicker({ onSelect, onClose }: EmojiPickerProps) {
  const [searchQuery, setSearchQuery] = React.useState('')
  const [activeCategory, setActiveCategory] = React.useState('recent')
  const [recentEmojis, setRecentEmojis] = React.useState<string[]>([])

  // Load recent emojis from localStorage
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        setRecentEmojis(Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [])
      }
    } catch {
      // Ignore parse errors
    }
  }, [])

  // Save emoji to recent
  const saveRecentEmoji = React.useCallback((emoji: string) => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      let recent: string[] = stored ? JSON.parse(stored) : []
      
      // Remove if already exists
      recent = recent.filter((e) => e !== emoji)
      
      // Add to front
      recent.unshift(emoji)
      
      // Keep only MAX_RECENT
      recent = recent.slice(0, MAX_RECENT)
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recent))
      setRecentEmojis(recent)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleEmojiClick = (emoji: string) => {
    saveRecentEmoji(emoji)
    onSelect(emoji)
  }

  // Filter emojis based on search
  const filteredCategories = React.useMemo(() => {
    if (!searchQuery.trim()) {
      // Update recent category with actual recent emojis
      return EMOJI_CATEGORIES.map((cat) =>
        cat.id === 'recent'
          ? { ...cat, emojis: recentEmojis }
          : cat
      )
    }

    const query = searchQuery.toLowerCase()
    const allEmojis = EMOJI_CATEGORIES.flatMap((cat) => cat.emojis)
    
    // Simple search - in real app, you'd search by emoji name/keywords
    return [
      {
        id: 'search',
        name: 'Search Results',
        icon: Search,
        emojis: allEmojis.filter((emoji) => emoji.includes(query)),
      },
    ]
  }, [searchQuery, recentEmojis])

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -10 }}
      transition={{ duration: 0.15 }}
      className="flex h-[420px] w-[360px] flex-col rounded-2xl border border-white/10 bg-[#1A3D63]/95 shadow-2xl backdrop-blur-xl"
    >
      {/* Header with search */}
      <div className="shrink-0 border-b border-white/10 p-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#B3CFE5]/60"
            aria-hidden="true"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search emojis..."
            className="h-9 w-full rounded-lg border border-white/10 bg-[#0A1931]/40 pl-9 pr-3 text-sm text-[#F6FAFD] placeholder:text-[#B3CFE5]/50 backdrop-blur-sm transition-all focus:border-[#4A7FA7] focus:outline-none focus:ring-2 focus:ring-[#4A7FA7]/30"
          />
        </div>
      </div>

      {/* Category tabs */}
      {!searchQuery && (
        <div className="flex shrink-0 items-center gap-1 border-b border-white/10 px-2 py-2">
          {EMOJI_CATEGORIES.map((category) => {
            const Icon = category.icon
            const isActive = activeCategory === category.id
            const disabled = category.id === 'recent' && recentEmojis.length === 0

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => !disabled && setActiveCategory(category.id)}
                disabled={disabled}
                title={category.name}
                className={cn(
                  'flex size-9 items-center justify-center rounded-lg transition-all',
                  isActive
                    ? 'bg-[#4A7FA7] text-[#F6FAFD] shadow-sm'
                    : 'text-[#B3CFE5] hover:bg-white/5 hover:text-[#F6FAFD]',
                  disabled && 'cursor-not-allowed opacity-30'
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            )
          })}
        </div>
      )}

      {/* Emoji grid */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <AnimatePresence mode="wait">
          {filteredCategories.map((category) => {
            if (searchQuery || category.id === activeCategory) {
              return (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.1 }}
                  className="p-3"
                >
                  {!searchQuery && (
                    <h3 className="mb-2 px-1 text-xs font-semibold text-[#B3CFE5]">
                      {category.name}
                    </h3>
                  )}
                  
                  {category.emojis.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <category.icon className="mb-2 size-8 text-[#B3CFE5]/40" />
                      <p className="text-sm text-[#B3CFE5]/70">
                        {category.id === 'recent'
                          ? 'No recent emojis yet'
                          : 'No results found'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-8 gap-1">
                      {category.emojis.map((emoji, idx) => (
                        <motion.button
                          key={`${emoji}-${idx}`}
                          type="button"
                          onClick={() => handleEmojiClick(emoji)}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.1, delay: idx * 0.005 }}
                          whileHover={{ scale: 1.3 }}
                          whileTap={{ scale: 0.9 }}
                          className="flex size-10 items-center justify-center rounded-lg text-2xl transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A7FA7]"
                        >
                          {emoji}
                        </motion.button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )
            }
            return null
          })}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-white/10 px-3 py-2 text-center">
        <p className="text-[10px] text-[#B3CFE5]/60">
          Click an emoji to insert it into your message
        </p>
      </div>
    </motion.div>
  )
}
