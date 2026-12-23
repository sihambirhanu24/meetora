'use client'

/**
 * PHASE 3: INTERACTIVE STICKER PICKER
 * 
 * Features:
 * - Dedicated sticker picker with categories
 * - Text-based stickers (kaomoji, ASCII art)
 * - Search stickers
 * - Recently used stickers
 * - Premium brand colors styling
 * - Beautiful display in conversations
 * 
 * Note: Using text-based stickers (kaomoji) which are open-source and license-free
 */

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search,
  Heart,
  Laugh,
  Frown,
  Star,
  Clock,
  Sparkles,
  Music,
  Gift,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

// Sticker categories with kaomoji and text-based stickers
const STICKER_CATEGORIES = [
  {
    id: 'recent',
    name: 'Recently Used',
    icon: Clock,
    stickers: [], // Will be populated from localStorage
  },
  {
    id: 'happy',
    name: 'Happy & Excited',
    icon: Laugh,
    stickers: [
      { text: '(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', name: 'Excited' },
      { text: '(｡◕‿◕｡)', name: 'Happy' },
      { text: '＼(^o^)／', name: 'Yay' },
      { text: 'ヽ(´▽`)/', name: 'Cheerful' },
      { text: '(ﾉ´ヮ`)ﾉ*: ･ﾟ', name: 'Sparkle' },
      { text: '٩(◕‿◕｡)۶', name: 'Happy Dance' },
      { text: '(≧◡≦)', name: 'Smile' },
      { text: '(◠‿◠)', name: 'Content' },
      { text: '(◕‿◕)', name: 'Joy' },
      { text: '＼(＾▽＾)／', name: 'Hooray' },
      { text: 'ヽ(^o^)丿', name: 'Celebrate' },
      { text: '(｡♥‿♥｡)', name: 'Love' },
      { text: '(◕ᴗ◕✿)', name: 'Kawaii' },
      { text: '(◍•ᴗ•◍)', name: 'Cute' },
      { text: '(｡･ω･｡)', name: 'Adorable' },
    ],
  },
  {
    id: 'love',
    name: 'Love & Hearts',
    icon: Heart,
    stickers: [
      { text: '(♥‿♥)', name: 'Love' },
      { text: '(｡♥‿♥｡)', name: 'Heart Eyes' },
      { text: '♡( ◡‿◡ )', name: 'Loving' },
      { text: '(◕‿◕)♡', name: 'Love You' },
      { text: '༼ つ ◕_◕ ༽つ♥', name: 'Sending Love' },
      { text: '(｡♥ᴗ♥｡)', name: 'Heart' },
      { text: '(´∩｡• ᵕ •｡∩`)', name: 'Blushing' },
      { text: '(⁄ ⁄•⁄ω⁄•⁄ ⁄)', name: 'Shy' },
      { text: '(｡･//ε//･｡)', name: 'Kiss' },
      { text: '( ˘ ³˘)♥', name: 'Smooch' },
      { text: '(づ｡◕‿‿◕｡)づ', name: 'Hug' },
      { text: '(づ￣ ³￣)づ', name: 'Kissy' },
    ],
  },
  {
    id: 'sad',
    name: 'Sad & Crying',
    icon: Frown,
    stickers: [
      { text: '(╥﹏╥)', name: 'Crying' },
      { text: '(ಥ﹏ಥ)', name: 'Tears' },
      { text: '(｡•́︿•̀｡)', name: 'Sad' },
      { text: '(´；ω；`)', name: 'Sobbing' },
      { text: '｡･ﾟ･(つД`)･ﾟ･｡', name: 'Waaa' },
      { text: '(⌣̩̩́_⌣̩̩̀)', name: 'Upset' },
      { text: '(｡╯︵╰｡)', name: 'Down' },
      { text: '( ; ω ; )', name: 'Weeping' },
      { text: '(◕︿◕✿)', name: 'Worried' },
      { text: '(╯︵╰,)', name: 'Disappointed' },
    ],
  },
  {
    id: 'cool',
    name: 'Cool & Confident',
    icon: Star,
    stickers: [
      { text: '(⌐■_■)', name: 'Cool' },
      { text: '(▀̿Ĺ̯▀̿ ̿)', name: 'Deal With It' },
      { text: '( •_•)>⌐■-■', name: 'Sunglasses' },
      { text: 'ᕦ(ò_óˇ)ᕤ', name: 'Flex' },
      { text: '(ง •̀_•́)ง', name: 'Fight' },
      { text: '(╯°□°)╯︵ ┻━┻', name: 'Table Flip' },
      { text: '┬─┬ノ( º _ ºノ)', name: 'Table Respect' },
      { text: '(ಠ_ಠ)', name: 'Disapproval' },
      { text: '¯\\_(ツ)_/¯', name: 'Shrug' },
      { text: '(¬_¬)', name: 'Skeptical' },
    ],
  },
  {
    id: 'music',
    name: 'Music & Party',
    icon: Music,
    stickers: [
      { text: '♪♫•*¨*•.¸¸♪♫', name: 'Music Notes' },
      { text: '(〜￣▽￣)〜', name: 'Dancing' },
      { text: '〜(^∇^〜）', name: 'Groove' },
      { text: '┏(＾0＾)┛', name: 'Dance' },
      { text: '┗(＾0＾)┓', name: 'Party' },
      { text: '♪┏(・o･)┛♪', name: 'Jam' },
      { text: '〜(￣▽￣〜)', name: 'Vibe' },
      { text: '┏(°.°)┛', name: 'Move' },
      { text: '♬♫♪◖(● o ●)◗♪♫♬', name: 'Headphones' },
      { text: '(ノ^_^)ノ', name: 'Celebrate' },
    ],
  },
  {
    id: 'magic',
    name: 'Magic & Sparkles',
    icon: Sparkles,
    stickers: [
      { text: '✨･ﾟ: *✨', name: 'Sparkle' },
      { text: '｡･:*:･ﾟ★,｡･:*:･ﾟ☆', name: 'Stars' },
      { text: '✨｡◕‿◕｡✨', name: 'Magic' },
      { text: '༼ つ ◕_◕ ༽つ✨', name: 'Wizard' },
      { text: '(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', name: 'Magical' },
      { text: '｡･:*:･ﾟ★', name: 'Shine' },
      { text: '✧･ﾟ: *✧･ﾟ:*', name: 'Glitter' },
      { text: '☆*:.｡. o(≧▽≦)o .｡.:*☆', name: 'Excited Sparkle' },
      { text: '*.✧', name: 'Twinkle' },
    ],
  },
  {
    id: 'gifts',
    name: 'Gifts & Celebration',
    icon: Gift,
    stickers: [
      { text: '🎁(◕‿◕)', name: 'Gift' },
      { text: '🎉(ﾉ◕ヮ◕)ﾉ*:･ﾟ✧', name: 'Party' },
      { text: '🎂(｡◕‿◕｡)', name: 'Birthday' },
      { text: '🎈(⌒‿⌒)', name: 'Balloon' },
      { text: '🎊＼(^o^)／', name: 'Celebration' },
      { text: '🎁✨(◠‿◠)', name: 'Present' },
      { text: '🎉🎊٩(◕‿◕｡)۶', name: 'Festive' },
      { text: '🎂🎉(≧◡≦)', name: 'Birthday Party' },
    ],
  },
]

const STORAGE_KEY = 'meetora_recent_stickers'
const MAX_RECENT = 20

interface Sticker {
  text: string
  name: string
}

interface StickerPickerProps {
  onSelect: (sticker: string) => void
  onClose?: () => void
}

export function StickerPicker({ onSelect, onClose }: StickerPickerProps) {
  const [searchQuery, setSearchQuery] = React.useState('')
  const [activeCategory, setActiveCategory] = React.useState('recent')
  const [recentStickers, setRecentStickers] = React.useState<Sticker[]>([])

  // Load recent stickers from localStorage
  React.useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const parsed = JSON.parse(stored)
        setRecentStickers(Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [])
      }
    } catch {
      // Ignore parse errors
    }
  }, [])

  // Save sticker to recent
  const saveRecentSticker = React.useCallback((sticker: Sticker) => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      let recent: Sticker[] = stored ? JSON.parse(stored) : []
      
      // Remove if already exists
      recent = recent.filter((s) => s.text !== sticker.text)
      
      // Add to front
      recent.unshift(sticker)
      
      // Keep only MAX_RECENT
      recent = recent.slice(0, MAX_RECENT)
      
      localStorage.setItem(STORAGE_KEY, JSON.stringify(recent))
      setRecentStickers(recent)
    } catch {
      // Ignore storage errors
    }
  }, [])

  const handleStickerClick = (sticker: Sticker) => {
    saveRecentSticker(sticker)
    onSelect(sticker.text)
  }

  // Filter stickers based on search
  const filteredCategories = React.useMemo(() => {
    if (!searchQuery.trim()) {
      // Update recent category with actual recent stickers
      return STICKER_CATEGORIES.map((cat) =>
        cat.id === 'recent'
          ? { ...cat, stickers: recentStickers }
          : cat
      )
    }

    const query = searchQuery.toLowerCase()
    const allStickers = STICKER_CATEGORIES.flatMap((cat) => cat.stickers)
    
    return [
      {
        id: 'search',
        name: 'Search Results',
        icon: Search,
        stickers: allStickers.filter((sticker) =>
          sticker.name.toLowerCase().includes(query) ||
          sticker.text.includes(query)
        ),
      },
    ]
  }, [searchQuery, recentStickers])

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: -10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: -10 }}
      transition={{ duration: 0.15 }}
      className="flex h-[420px] w-[380px] flex-col rounded-2xl border border-white/10 bg-[#1A3D63]/95 shadow-2xl backdrop-blur-xl"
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
            placeholder="Search stickers..."
            className="h-9 w-full rounded-lg border border-white/10 bg-[#0A1931]/40 pl-9 pr-3 text-sm text-[#F6FAFD] placeholder:text-[#B3CFE5]/50 backdrop-blur-sm transition-all focus:border-[#4A7FA7] focus:outline-none focus:ring-2 focus:ring-[#4A7FA7]/30"
          />
        </div>
      </div>

      {/* Category tabs */}
      {!searchQuery && (
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 px-2 py-2 scrollbar-thin">
          {STICKER_CATEGORIES.map((category) => {
            const Icon = category.icon
            const isActive = activeCategory === category.id
            const disabled = category.id === 'recent' && recentStickers.length === 0

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => !disabled && setActiveCategory(category.id)}
                disabled={disabled}
                title={category.name}
                className={cn(
                  'flex shrink-0 size-9 items-center justify-center rounded-lg transition-all',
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

      {/* Sticker grid */}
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
                  
                  {category.stickers.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                      <category.icon className="mb-2 size-8 text-[#B3CFE5]/40" />
                      <p className="text-sm text-[#B3CFE5]/70">
                        {category.id === 'recent'
                          ? 'No recent stickers yet'
                          : 'No results found'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {category.stickers.map((sticker, idx) => (
                        <motion.button
                          key={`${sticker.text}-${idx}`}
                          type="button"
                          onClick={() => handleStickerClick(sticker)}
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.1, delay: idx * 0.01 }}
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          className="group flex flex-col items-center justify-center gap-1 rounded-xl border border-white/5 bg-[#0A1931]/30 p-3 transition-all hover:border-[#4A7FA7]/30 hover:bg-[#0A1931]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4A7FA7]"
                        >
                          <span className="text-2xl font-mono text-[#F6FAFD]">
                            {sticker.text}
                          </span>
                          <span className="text-[10px] text-[#B3CFE5]/70 group-hover:text-[#B3CFE5]">
                            {sticker.name}
                          </span>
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
          Click a sticker to send it as a message
        </p>
      </div>
    </motion.div>
  )
}
