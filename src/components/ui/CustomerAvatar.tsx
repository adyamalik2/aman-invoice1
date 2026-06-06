const AVATAR_COLORS = [
  { bg: '#EEF2FF', text: '#4F46E5' },
  { bg: '#E8F5EE', text: '#166638' },
  { bg: '#FEF3C7', text: '#92400E' },
  { bg: '#FCE7F3', text: '#9D174D' },
  { bg: '#E0F2FE', text: '#0369A1' },
  { bg: '#F0FDF4', text: '#166534' },
]

const getInitials = (name: string): string => {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() || '')
    .join('')

  return initials || '?'
}

interface CustomerAvatarProps {
  name?: string
  size?: number
}

export function CustomerAvatar({ name = '', size = 44 }: CustomerAvatarProps) {
  const colorIndex = (name.charCodeAt(0) || 0) % AVATAR_COLORS.length
  const { bg, text } = AVATAR_COLORS[colorIndex]

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-lg"
      style={{
        backgroundColor: bg,
        color: text,
        fontSize: `${Math.round(size * 0.32)}px`,
        fontWeight: 700,
        height: size,
        width: size,
      }}
    >
      {getInitials(name)}
    </span>
  )
}
