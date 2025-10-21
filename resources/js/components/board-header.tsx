import { Board } from '@/lib/store'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { MoreHorizontal, Users, Star, Archive, Trash2, UserPlus, Globe, Lock } from 'lucide-react'
import { useState } from 'react'
import api from '@/lib/axios'
import { toast } from 'sonner'
import { router } from '@inertiajs/react'

interface BoardHeaderProps {
  board: Board
  onBoardUpdate: () => void
}

export function BoardHeader({ board, onBoardUpdate }: BoardHeaderProps) {
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<'admin' | 'member'>('member')
  const [isLoading, setIsLoading] = useState(false)

  const handleInviteMember = async () => {
    if (!inviteEmail.trim()) {
      toast.error('Please enter an email address')
      return
    }

    setIsLoading(true)
    try {
      await api.post(`/boards/${board.id}/invite`, {
        email: inviteEmail,
        role: inviteRole,
      })
      setInviteEmail('')
      setIsInviteDialogOpen(false)
      onBoardUpdate()
      toast.success('Member invited successfully')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to invite member')
    } finally {
      setIsLoading(false)
    }
  }

  const handleArchiveBoard = async () => {
    if (!confirm('Are you sure you want to archive this board?')) return

    try {
      await api.patch(`/boards/${board.id}`, { is_archived: true })
      toast.success('Board archived')
      router.visit('/boards')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to archive board')
    }
  }

  const handleDeleteBoard = async () => {
    if (!confirm('Are you sure you want to delete this board? This action cannot be undone.')) return

    try {
      await api.delete(`/boards/${board.id}`)
      toast.success('Board deleted')
      router.visit('/boards')
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to delete board')
    }
  }

  const getVisibilityIcon = () => {
    switch (board.visibility) {
      case 'public':
        return <Globe className="h-4 w-4" />
      case 'team':
        return <Users className="h-4 w-4" />
      default:
        return <Lock className="h-4 w-4" />
    }
  }

  return (
    <div className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-4">
          <div
            className="h-10 w-10 rounded"
            style={{ backgroundColor: board.background_color }}
          />
          <div>
            <h1 className="text-xl font-bold">{board.title}</h1>
            {board.description && (
              <p className="text-sm text-muted-foreground">{board.description}</p>
            )}
          </div>
          <Badge variant="secondary" className="gap-1">
            {getVisibilityIcon()}
            <span className="capitalize">{board.visibility}</span>
          </Badge>
        </div>

        <div className="flex items-center gap-3">
          {/* Members Avatars */}
          <div className="flex -space-x-2">
            {board.members?.slice(0, 5).map((member) => (
              <Avatar key={member.id} className="h-8 w-8 border-2 border-background">
                <AvatarFallback className="text-xs">
                  {member.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
            ))}
            {(board.members?.length || 0) > 5 && (
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-muted text-xs">
                +{(board.members?.length || 0) - 5}
              </div>
            )}
          </div>

          {/* Invite Member Button */}
          <Dialog open={isInviteDialogOpen} onOpenChange={setIsInviteDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm">
                <UserPlus className="mr-2 h-4 w-4" />
                Invite
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Invite Member to Board</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="invite-email">Email Address</Label>
                  <Input
                    id="invite-email"
                    type="email"
                    placeholder="colleague@example.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="invite-role">Role</Label>
                  <select
                    id="invite-role"
                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors"
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as 'admin' | 'member')}
                  >
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <Button onClick={handleInviteMember} className="w-full" disabled={isLoading}>
                  {isLoading ? 'Inviting...' : 'Send Invitation'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Board Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>
                <Star className="mr-2 h-4 w-4" />
                Add to Favorites
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleArchiveBoard}>
                <Archive className="mr-2 h-4 w-4" />
                Archive Board
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDeleteBoard} className="text-destructive">
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Board
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  )
}
