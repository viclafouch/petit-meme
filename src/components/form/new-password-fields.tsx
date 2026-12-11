import { withFieldGroup } from '~/components/form/use-app-form'
import { m } from '~/paraglide/messages'

export const NewPasswordFields = withFieldGroup({
  defaultValues: {
    password: '',
    confirmPassword: ''
  },
  props: {
    passwordLabel: ''
  },
  render: ({ group, passwordLabel }) => {
    return (
      <>
        <group.AppField
          name="password"
          children={(field) => {
            return (
              <field.PasswordField
                label={passwordLabel}
                kind="new"
                name="password"
              />
            )
          }}
        />
        <group.AppField
          name="confirmPassword"
          children={(field) => {
            return (
              <field.PasswordField
                label={m.auth_confirm_password()}
                kind="new"
              />
            )
          }}
        />
      </>
    )
  }
})
