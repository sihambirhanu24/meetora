'use client'

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Search, Check, Users, Hash, Send, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'

export interface ForwardConversation {
  id: string
  name: string
  type: 'direct' | 'group' | 'channel'
  avatarUrl?: string
  participantCount?: number
}

interface ForwardDialogProps {
  isOpen: boolean
  onClose: () => void
  conversations: ForwardConversation[]
  onForward: (conversationIds: string[]) => Promise<void>
  className?: string
}

export function ForwardDialog({
  isOpen,
  onClose,
  conversations,
  onForward,
  className,
}: ForwardDialogProps) {
  const [searchQuery, setSearchQuery] = React.useState('')
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [isForwarding, setIsForwarding] = React.useState(false)

  const filteredConversations = React.useMemo(() => {
    if (!searchQuery.trim()) return conversations
    const query = searchQuery.toLowerCase()
    return conversations.filter((conv) =>
      conv.name.toLowerCase().includes(query)
    )
  }, [conversations, searchQuery])

  const handleToggleSelect = (conversationId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(conversationId)) {
        next.delete(conversationId)
      } else {
        next.add(conversationId)
      }
      return next
    })
  }

  const handleForward = async () => {
    if (selectedIds.size === 0 || isForwarding) return
    setIsForwarding(true)
    try {
      await onForward(Array.from(selectedIds))
      setSelectedIds(new Set())
      setSearchQuery('')
      onClose()
    } catch (error) {
      console.error('Forward failed:', error)
    } finally {
      setIsForwarding(false)
    }
  }

  const handleClose = () => {
    if (!isForwarding) {
      setSelectedIds(new Set())
      setSearchQuery('')
      onClose()
    }
  }

  if (!isOpen) return null

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 bg-[#0A1931]/80 backdrop-blur-sm"
          />

          {/* Dialog */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={cn(
              'fixed left-1/2 top-1/2 z-50 w-full max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-white/10 bg-[#1A3D63] shadow-2xl',
              className
            )}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <h2 className="text-lg font-semibold text-[#F6FAFD]">
                Forward Message
              </h2>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleClose}
                disabled={isForwarding}
                className="text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
              >
                <X className="size-4" />
              </Button>
            </div>

            {/* Search */}
            <div className="border-b border-white/10 p-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#B3CFE5]/70" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  className="pl-9 border-white/10 bg-[#0A1931]/40 text-[#F6FAFD] placeholder:text-[#B3CFE5]/50"
                />
              </div>
            </div>

            {/* Conversation List */}
            <div className="max-h-[400px] overflow-y-auto scrollbar-thin">
              {filteredConversations.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-[#B3CFE5]/70">No conversations found</p>
                </div>
              ) : (
                <div className="p-2">
                  {filteredConversations.map((conv) => {
                    const isSelected = selectedIds.has(conv.id)
                    const Icon = conv.type === 'channel' ? Hash : Users

                    return (
                      <button
                        key={conv.id}
                        onClick={() => handleToggleSelect(conv.id)}
                        disabled={isForwarding}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-lg p-3 text-left transition-colors',
                          isSelected
                            ? 'bg-[#4A7FA7]/20'
                            : 'hover:bg-white/5'
                        )}
                      >
                        {/* Avatar/Icon */}
                        <div
                          className={cn(
                            'flex size-10 shrink-0 items-center justify-center rounded-full',
                            isSelected
                              ? 'bg-[#4A7FA7] text-[#F6FAFD]'
                              : 'bg-[#0A1931]/60 text-[#B3CFE5]'
                          )}
                        >
                          {conv.avatarUrl ? (
                            <img
                              src={conv.avatarUrl}
                              alt={conv.name}
                              className="size-full rounded-full object-cover"
                            />
                          ) : (
                            <Icon className="size-5" />
                          )}
                        </div>

                        {/* Info */}
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-[#F6FAFD]">
                            {conv.name}
                          </p>
                          {conv.participantCount && (
                            <p className="text-xs text-[#B3CFE5]/70">
                              {conv.participantCount} member{conv.participantCount > 1 ? 's' : ''}
                            </p>
                          )}
                        </div>

                        {/* Checkbox */}
                        <div
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded border-2 transition-colors',
                            isSelected
                              ? 'border-[#4A7FA7] bg-[#4A7FA7]'
                              : 'border-[#B3CFE5]/30'
                          )}
                        >
                          {isSelected && <Check className="size-3 text-[#F6FAFD]" />}
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/10 p-4">
              <p className="text-sm text-[#B3CFE5]/70">
                {selectedIds.size} selected
              </p>
              <Button
                onClick={handleForward}
                disabled={selectedIds.size === 0 || isForwarding}
                className="bg-gradient-to-br from-[#4A7FA7] to-[#1A3D63] text-[#F6FAFD] shadow-lg hover:from-[#4A7FA7]/90 hover:to-[#1A3D63]/90 disabled:opacity-50"
              >
                {isForwarding ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Forwarding...
                  </>
                ) : (
                  <>
                    <Send className="mr-2 size-4" />
                    Forward
                  </>
                )}
              </Button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
