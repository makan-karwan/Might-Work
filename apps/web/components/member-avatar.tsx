import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar"
import { cn } from "@workspace/ui/lib/utils"

import { avatarColor, initials } from "@/lib/trip-display"

// A member's initials in their own colour. The name is usually written next to it, so screen
// readers skip the initials unless `labelled` asks for the name to be read out instead.
// Other props (for example from a TooltipTrigger) go to the shadcn Avatar.
export function MemberAvatar({
  id,
  name,
  labelled = false,
  className,
  ...props
}: React.ComponentProps<typeof Avatar> & {
  id: string
  name: string
  labelled?: boolean
}) {
  return (
    <Avatar
      className={className}
      aria-hidden={labelled ? undefined : true}
      aria-label={labelled ? name : undefined}
      role={labelled ? "img" : undefined}
      {...props}
    >
      <AvatarFallback
        className={cn(
          "font-medium whitespace-nowrap text-white",
          avatarColor(id)
        )}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}
