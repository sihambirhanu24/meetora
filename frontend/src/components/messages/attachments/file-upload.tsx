'use client'

import * as React from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, FileIcon, Image, Video, Music, FileText, Upload, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils/cn'

export interface UploadFile {
  file: File
  id: string
  preview?: string
  progress: number
  error?: string
}

interface FileUploadProps {
  files: UploadFile[]
  onFilesSelect: (files: File[]) => void
  onFileRemove: (fileId: string) => void
  maxFiles?: number
  maxSizeBytes?: number
  acceptedTypes?: string[]
  className?: string
}

const MAX_FILE_SIZE = 15 * 1024 * 1024 // 15MB
const ACCEPTED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
]

function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

function getFileIcon(type: string) {
  if (type.startsWith('image/')) return Image
  if (type.startsWith('video/')) return Video
  if (type.startsWith('audio/')) return Music
  if (type.includes('pdf') || type.includes('document') || type.includes('text')) return FileText
  return FileIcon
}

export function FileUpload({
  files,
  onFilesSelect,
  onFileRemove,
  maxFiles = 5,
  maxSizeBytes = MAX_FILE_SIZE,
  acceptedTypes = ACCEPTED_TYPES,
  className,
}: FileUploadProps) {
  const [isDragging, setIsDragging] = React.useState(false)
  const fileInputRef = React.useRef<HTMLInputElement>(null)

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const droppedFiles = Array.from(e.dataTransfer.files)
    handleFiles(droppedFiles)
  }

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files)
      handleFiles(selectedFiles)
    }
  }

  const handleFiles = (newFiles: File[]) => {
    if (files.length + newFiles.length > maxFiles) {
      alert(`Maximum ${maxFiles} files allowed`)
      return
    }

    const validFiles = newFiles.filter((file) => {
      if (file.size > maxSizeBytes) {
        alert(`${file.name} exceeds ${formatFileSize(maxSizeBytes)} limit`)
        return false
      }
      if (!acceptedTypes.includes(file.type)) {
        alert(`${file.name} file type not supported`)
        return false
      }
      return true
    })

    if (validFiles.length > 0) {
      onFilesSelect(validFiles)
    }
  }

  return (
    <div className={cn('w-full', className)}>
      {/* File List */}
      <AnimatePresence>
        {files.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mb-3 space-y-2"
          >
            {files.map((uploadFile) => {
              const FileIconComponent = getFileIcon(uploadFile.file.type)
              const isImage = uploadFile.file.type.startsWith('image/')
              
              return (
                <motion.div
                  key={uploadFile.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#1A3D63]/40 p-3 backdrop-blur-sm"
                >
                  {/* Preview or Icon */}
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-[#0A1931]/60">
                    {isImage && uploadFile.preview ? (
                      <img
                        src={uploadFile.preview}
                        alt={uploadFile.file.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <FileIconComponent className="size-6 text-[#B3CFE5]" />
                      </div>
                    )}
                  </div>

                  {/* File Info */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#F6FAFD]">
                      {uploadFile.file.name}
                    </p>
                    <p className="text-xs text-[#B3CFE5]/70">
                      {formatFileSize(uploadFile.file.size)}
                    </p>

                    {/* Progress Bar */}
                    {uploadFile.progress < 100 && !uploadFile.error && (
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[#0A1931]/60">
                        <motion.div
                          className="h-full bg-gradient-to-r from-[#4A7FA7] to-[#B3CFE5]"
                          initial={{ width: 0 }}
                          animate={{ width: `${uploadFile.progress}%` }}
                          transition={{ duration: 0.3 }}
                        />
                      </div>
                    )}

                    {/* Error */}
                    {uploadFile.error && (
                      <div className="mt-1 flex items-center gap-1 text-xs text-red-400">
                        <AlertCircle className="size-3" />
                        <span>{uploadFile.error}</span>
                      </div>
                    )}
                  </div>

                  {/* Remove Button */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onFileRemove(uploadFile.id)}
                    className="shrink-0 text-[#B3CFE5] hover:bg-white/10 hover:text-[#F6FAFD]"
                    aria-label="Remove file"
                  >
                    <X className="size-4" />
                  </Button>
                </motion.div>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Upload Area */}
      {files.length < maxFiles && (
        <div
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={cn(
            'cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-all',
            isDragging
              ? 'border-[#4A7FA7] bg-[#4A7FA7]/10'
              : 'border-white/20 bg-[#1A3D63]/20 hover:border-[#4A7FA7]/50 hover:bg-[#1A3D63]/40'
          )}
        >
          <Upload className="mx-auto mb-2 size-8 text-[#B3CFE5]" />
          <p className="text-sm font-medium text-[#F6FAFD]">
            {isDragging ? 'Drop files here' : 'Click to upload or drag and drop'}
          </p>
          <p className="mt-1 text-xs text-[#B3CFE5]/70">
            Max {maxFiles} files, {formatFileSize(maxSizeBytes)} each
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={acceptedTypes.join(',')}
            onChange={handleFileInput}
            className="hidden"
          />
        </div>
      )}
    </div>
  )
}
