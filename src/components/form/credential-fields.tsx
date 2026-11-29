import { TextField } from '~/components/form/text-field'
import { Input } from '~/components/ui/input'
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '~/constants/auth'
import { m } from '~/paraglide/messages'

export const EmailField = () => {
  return (
    <TextField
      label={m.common_email()}
      required
      type="email"
      autoComplete="username"
      spellCheck={false}
      placeholder={m.auth_email_placeholder()}
    />
  )
}

type PasswordFieldProps = {
  label: string
  kind: 'current' | 'new'
  name?: string
  placeholder?: string
}

export const PasswordField = ({
  label,
  kind,
  name,
  placeholder = '******'
}: PasswordFieldProps) => {
  return (
    <TextField
      label={label}
      required
      type="password"
      placeholder={placeholder}
      {...(kind === 'current'
        ? { autoComplete: 'current-password' }
        : {
            autoComplete: 'new-password',
            minLength: PASSWORD_MIN_LENGTH,
            maxLength: PASSWORD_MAX_LENGTH
          })}
      {...(name === undefined ? {} : { name })}
    />
  )
}

type HiddenUsernameInputProps = {
  email: string
}

export const HiddenUsernameInput = ({ email }: HiddenUsernameInputProps) => {
  return (
    <Input
      type="email"
      autoComplete="username"
      aria-label={m.common_email()}
      value={email}
      readOnly
      className="hidden"
    />
  )
}
