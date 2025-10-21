import AppLayout from '@/layouts/app-layout'
import { Board } from '@/lib/store'
import { type BreadcrumbItem } from '@/types'
import { Head, router } from '@inertiajs/react'
import { KanbanBoard } from '@/components/kanban/KanbanBoard'
import { BoardHeader } from '@/components/board-header'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { useState, useEffect, useRef } from 'react'
import { Calendar, User, Tag, MessageSquare, X, FolderKanban, Paperclip, Download, Trash2, FileIcon, Image as ImageIcon, Eye, ZoomIn, ZoomOut, RotateCw } from 'lucide-react'
import api from '@/lib/axios'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

// Card categories
const CARD_CATEGORIES = {
  backlog: 'Backlog',
  todo: 'To Do',
  in_progress: 'In Progress',
  review: 'In Review',
  testing: 'Testing',
  done: 'Done',
  bug: 'Bug',
  feature: 'Feature',
  improvement: 'Improvement',
}

interface BoardShowProps {
  board: Board
}

export default function BoardShow({ board: initialBoard }: BoardShowProps) {
  const [board, setBoard] = useState(initialBoard)
  const [selectedCardId, setSelectedCardId] = useState<number | null>(null)
  const [selectedCard, setSelectedCard] = useState<any>(null)
  const [cardMode, setCardMode] = useState<'view' | 'create'>('view')
  const [createInListId, setCreateInListId] = useState<number | null>(null)
  const [newComment, setNewComment] = useState('')
  const [hasChanges, setHasChanges] = useState(false)
  const [isUploadingFile, setIsUploadingFile] = useState(false)
  const [previewImage, setPreviewImage] = useState<{ url: string; filename: string } | null>(null)
  const [imageZoom, setImageZoom] = useState(100) // Percentage
  const [imageRotation, setImageRotation] = useState(0) // Degrees
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Sync board state when props change (after Inertia reload)
  useEffect(() => {
    setBoard(initialBoard)

    // Update selected card if modal is open
    if (selectedCardId) {
      for (const list of initialBoard.lists || []) {
        const card = list.cards?.find((c) => c.id === selectedCardId)
        if (card) {
          setSelectedCard({ ...card, list: { id: list.id, title: list.title } })
          break
        }
      }
    }
  }, [initialBoard, selectedCardId])

  const breadcrumbs: BreadcrumbItem[] = [
    {
      title: 'Boards',
      href: '/boards',
    },
    {
      title: board.title,
      href: `/boards/${board.id}`,
    },
  ]

  const handleBoardUpdate = () => {
    router.reload({ only: ['board'] })
  }

  const findCard = (cardId: number) => {
    for (const list of board.lists || []) {
      const card = list.cards?.find((c) => c.id === cardId)
      if (card) {
        return { ...card, list: { id: list.id, title: list.title } }
      }
    }
    return null
  }

  const handleCardClick = (cardId: number) => {
    setSelectedCardId(cardId)
    setCardMode('view')
    const card = findCard(cardId)
    if (card) {
      // Set category to the list_id for the selector
      setSelectedCard({ ...card, category: card.list.id })
      setHasChanges(false)
    } else {
      toast.error('Card not found')
    }
  }

  const handleCreateCard = (listId: number) => {
    setCardMode('create')
    setCreateInListId(listId)
    setSelectedCardId(null)
    setSelectedCard({
      title: '',
      description: '',
      category: listId, // Set to the list ID where card will be created
      due_date: null,
      is_completed: false,
      cover_color: '#0079bf',
    })
    setHasChanges(false)
  }

  const handleCloseCardModal = () => {
    if (hasChanges && !confirm('You have unsaved changes. Are you sure you want to close?')) {
      return
    }
    setSelectedCardId(null)
    setSelectedCard(null)
    setCardMode('view')
    setCreateInListId(null)
    setNewComment('')
    setHasChanges(false)
  }

  const handleCardFieldChange = (field: string, value: any) => {
    setSelectedCard({ ...selectedCard, [field]: value })
    setHasChanges(true)
  }

  const handleSaveCard = (e: React.FormEvent) => {

    e.preventDefault()
    if (!selectedCard) return

    if (cardMode === 'create') {
      // Create new card
      if (!selectedCard.title?.trim()) {
        toast.error('Card title is required')
        return
      }

      router.post(
        `/lists/${createInListId}/cards`,
        {
          title: selectedCard.title,
          description: selectedCard.description,
          category: selectedCard.category,
          due_date: selectedCard.due_date,
          cover_color: selectedCard.cover_color,
        },
        {
          preserveScroll: true,
          onSuccess: () => {
            toast.success('Card created successfully')
            handleCloseCardModal()
          },
          onError: (errors) => {
            toast.error(errors.title || 'Failed to create card')
          },
        }
      )
    } else {
      // Update existing card
      router.patch(
        `/cards/${selectedCard.id}`,
        {
          title: selectedCard.title,
          description: selectedCard.description,
          category: selectedCard.category,
          due_date: selectedCard.due_date,
          is_completed: selectedCard.is_completed,
          cover_color: selectedCard.cover_color,
        },
        {
          preserveScroll: true,
          preserveState: true,
          onSuccess: () => {
            toast.success('Card updated successfully')
            setHasChanges(false)
          },
          onError: (errors) => {
            toast.error('Failed to update card')
            console.log(errors)
          },
        }
      )
    }
  }
  console.log({selectedCard})

  const handleAddComment = async () => {
    if (!selectedCard || !newComment.trim()) return

    try {
      await api.post(`/cards/${selectedCard.id}/comments`, {
        content: newComment,
      })
      setNewComment('')
      handleBoardUpdate() // Reload board to get updated comments
      toast.success('Comment added')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to add comment');
      console.log(error)
    }
  }

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file || !selectedCard) return

    // Check file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB')
      return
    }

    setIsUploadingFile(true)

    const formData = new FormData()
    formData.append('file', file)

    router.post(`/cards/${selectedCard.id}/attachments`, formData, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => {
        toast.success('File uploaded successfully')
        if (fileInputRef.current) {
          fileInputRef.current.value = ''
        }
      },
      onError: (errors) => {
        toast.error('Failed to upload file')
        console.log(errors)
      },
      onFinish: () => {
        setIsUploadingFile(false)
      },
    })
  }

  const handleDeleteAttachment = (attachmentId: number) => {
    if (!confirm('Are you sure you want to delete this attachment?')) return

    router.delete(`/attachments/${attachmentId}`, {
      preserveScroll: true,
      preserveState: true,
      onSuccess: () => {
        toast.success('Attachment deleted')
      },
      onError: () => {
        toast.error('Failed to delete attachment')
      },
    })
  }

  const handleOpenPreview = (url: string, filename: string) => {
    setPreviewImage({ url, filename })
    setImageZoom(100)
    setImageRotation(0)
  }

  const handleClosePreview = () => {
    setPreviewImage(null)
    setImageZoom(100)
    setImageRotation(0)
  }

  const handleZoomIn = () => {
    setImageZoom((prev) => Math.min(prev + 25, 300)) // Max 300%
  }

  const handleZoomOut = () => {
    setImageZoom((prev) => Math.max(prev - 25, 25)) // Min 25%
  }

  const handleRotate = () => {
    setImageRotation((prev) => (prev + 90) % 360)
  }

  const handleResetZoom = () => {
    setImageZoom(100)
    setImageRotation(0)
  }

  return (
    <AppLayout breadcrumbs={breadcrumbs}>
      <Head title={board.title} />

      <div className="flex h-full flex-col">
        <BoardHeader board={board} onBoardUpdate={handleBoardUpdate} />
        <KanbanBoard
          board={board}
          onBoardUpdate={handleBoardUpdate}
          onCardClick={handleCardClick}
          onCreateCard={handleCreateCard}
        />
      </div>

      {/* Card Detail Modal */}
      <Dialog open={selectedCard !== null} onOpenChange={(open) => !open && handleCloseCardModal()}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {selectedCard ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
              <DialogHeader>
                <DialogTitle className="text-2xl">
                  {cardMode === 'create' ? 'Create New Card' : selectedCard.title || 'Edit Card'}
                </DialogTitle>
                {cardMode === 'view' && selectedCard.list && (
                  <p className="text-sm text-muted-foreground">
                    in list <span className="font-medium">{selectedCard.list?.title}</span>
                  </p>
                )}
              </DialogHeader>

              {/* Card Details */}
              <div className="grid gap-6 md:grid-cols-3">
                <div className="space-y-6 md:col-span-2">
                  {/* Title */}
                  <div>
                    <Label className="text-base font-semibold">Title *</Label>
                    <Input
                      value={selectedCard.title || ''}
                      onChange={(e) => handleCardFieldChange('title', e.target.value)}
                      placeholder="Enter card title..."
                      className="mt-2"
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <Label className="text-base font-semibold">Description</Label>
                    <Textarea
                      value={selectedCard.description || ''}
                      onChange={(e) => handleCardFieldChange('description', e.target.value)}
                      placeholder="Add a more detailed description..."
                      className="mt-2 min-h-24"
                    />
                  </div>

                  {/* Comments - Only show in edit mode */}
                  {cardMode === 'view' && (
                    <div>
                      <Label className="text-base font-semibold">
                        <MessageSquare className="mr-2 inline h-4 w-4" />
                        Comments
                      </Label>
                      <div className="mt-4 space-y-4">
                        {selectedCard.comments?.map((comment: any) => (
                          <div key={comment.id} className="flex gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback>
                                {comment.user.name
                                  .split(' ')
                                  .map((n: string) => n[0])
                                  .join('')
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1 rounded-md border p-3">
                              <div className="flex items-center justify-between">
                                <p className="font-medium">{comment.user.name}</p>
                                <span className="text-xs text-muted-foreground">
                                  {new Date(comment.created_at).toLocaleString()}
                                </span>
                              </div>
                              <p className="mt-1 text-sm">{comment.content}</p>
                            </div>
                          </div>
                        ))}

                        {/* Add Comment */}
                        <div className="flex gap-2">
                          <Input
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            placeholder="Write a comment..."
                            onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                          />
                          <Button onClick={handleAddComment}>Post</Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Attachments */}
                  <div>
                    <Label className="text-base font-semibold">
                      <Paperclip className="mr-2 inline h-4 w-4" />
                      Attachments
                    </Label>

                    <div className="mt-4 space-y-3">
                      {selectedCard.attachments?.map((attachment: any) => (
                        <div
                          key={attachment.id}
                          className="flex items-center gap-3 rounded-md border p-3 transition-colors hover:bg-muted/50"
                        >
                          {attachment.is_image ? (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted">
                              <img
                                src={attachment.url}
                                alt={attachment.original_filename}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded border bg-muted">
                              <FileIcon className="h-8 w-8 text-muted-foreground" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <p className="truncate text-sm font-medium">{attachment.original_filename}</p>
                            <p className="text-xs text-muted-foreground">
                              {attachment.human_file_size} • Uploaded by {attachment.uploader?.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(attachment.created_at).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex gap-2">
                            {attachment.is_image && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  setPreviewImage({
                                    url: attachment.url,
                                    filename: attachment.original_filename,
                                  })
                                }
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              asChild
                            >
                              <a href={attachment.url} target="_blank" rel="noopener noreferrer" download>
                                <Download className="h-4 w-4" />
                              </a>
                            </Button>
                            {cardMode === 'view' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteAttachment(attachment.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}

                      {/* Upload Button */}
                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          onChange={handleFileUpload}
                          className="hidden"
                          accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.rar"
                        />
                        <Button
                          variant="outline"
                          className="w-full"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isUploadingFile || cardMode === 'create'}
                        >
                          <Paperclip className="mr-2 h-4 w-4" />
                          {isUploadingFile ? 'Uploading...' : 'Add Attachment'}
                        </Button>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Max file size: 10MB
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sidebar */}
                <div className="space-y-4">
                  {/* Category / Move to List */}
                  <div>
                    <Label className="text-sm font-semibold">
                      <FolderKanban className="mr-2 inline h-4 w-4" />
                      Move to List
                    </Label>
                    <Select
                      value={selectedCard.category?.toString() || selectedCard.list?.id?.toString() || 'none'}
                      onValueChange={(value) => handleCardFieldChange('category', value === 'none' ? null : parseInt(value))}
                    >
                      <SelectTrigger className="mt-2 w-full">
                        <SelectValue placeholder="Select list..." />
                      </SelectTrigger>
                      <SelectContent>
                        {board.lists?.map((list) => (
                          <SelectItem key={list.id} value={list.id.toString()}>
                            {list.title}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {cardMode === 'view' && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Changing list will move this card
                      </p>
                    )}
                  </div>

                  {/* Status */}
                  <div>
                    <Label className="text-sm font-semibold">Status</Label>
                    <Button
                      variant={selectedCard.is_completed ? 'default' : 'outline'}
                      className="mt-2 w-full"
                      onClick={() => handleCardFieldChange('is_completed', !selectedCard.is_completed)}
                    >
                      {selectedCard.is_completed ? 'Completed' : 'Mark Complete'}
                    </Button>
                  </div>

                  {/* Due Date */}
                  <div>
                    <Label className="text-sm font-semibold">
                      <Calendar className="mr-2 inline h-4 w-4" />
                      Due Date
                    </Label>
                    <Input
                      type="date"
                      value={selectedCard.due_date ? new Date(selectedCard.due_date).toISOString().split('T')[0] : ''}
                      onChange={(e) => handleCardFieldChange('due_date', e.target.value || null)}
                      className="mt-2"
                    />
                  </div>

                  {/* Members */}
                  <div>
                    <Label className="text-sm font-semibold">
                      <User className="mr-2 inline h-4 w-4" />
                      Members
                    </Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedCard.members?.map((member: any) => (
                        <Avatar key={member.id} className="h-8 w-8">
                          <AvatarFallback>
                            {member.name
                              .split(' ')
                              .map((n: string) => n[0])
                              .join('')
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                      ))}
                    </div>
                  </div>

                  {/* Labels */}
                  <div>
                    <Label className="text-sm font-semibold">
                      <Tag className="mr-2 inline h-4 w-4" />
                      Labels
                    </Label>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedCard.labels?.map((label: any) => (
                        <Badge
                          key={label.id}
                          variant="secondary"
                          style={{
                            backgroundColor: label.color + '20',
                            borderColor: label.color,
                            color: label.color,
                          }}
                        >
                          {label.name}
                        </Badge>
                      ))}
                    </div>
                  </div>

                  {/* Cover Color */}
                  <div>
                    <Label className="text-sm font-semibold">Cover Color</Label>
                    <Input
                      type="color"
                      value={selectedCard.cover_color || '#0079bf'}
                      onChange={(e) => handleCardFieldChange('cover_color', e.target.value)}
                      className="mt-2"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-2 border-t pt-4">
                <Button variant="outline" onClick={handleCloseCardModal}>
                  Cancel
                </Button>
                <Button
                  onClick={handleSaveCard}
                  disabled={cardMode === 'create' && !selectedCard.title?.trim()}
                >
                  {cardMode === 'create' ? 'Create Card' : 'Save Changes'}
                </Button>
              </div>
            </motion.div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Image Preview Dialog */}
      <Dialog open={previewImage !== null} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{previewImage?.filename}</DialogTitle>
          </DialogHeader>
          <div className="relative flex items-center justify-center bg-muted/50 rounded-lg overflow-hidden">
            {previewImage && (
              <img
                src={previewImage.url}
                alt={previewImage.filename}
                className="max-h-[80vh] w-auto object-contain"
              />
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPreviewImage(null)}>
              Close
            </Button>
            <Button asChild>
              <a href={previewImage?.url} target="_blank" rel="noopener noreferrer" download>
                <Download className="mr-2 h-4 w-4" />
                Download
              </a>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppLayout>
  )
}
