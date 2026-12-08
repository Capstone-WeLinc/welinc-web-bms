import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from '../../lib/toast';
import { changeOwnPassword } from './api';
import { apiMessage } from './errors';
import { passwordCheckFailure } from './passwordCheck';
import { changePasswordSchema, PASSWORD_RULES_HINT, type ChangePasswordValues } from './profileSchemas';
import { Button, Field, FormAlert, PasswordInput, Section } from './ui';

const EMPTY: ChangePasswordValues = { currentPassword: '', newPassword: '', confirmPassword: '' };
const FIELDS = [
  { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password', description: undefined },
  { name: 'newPassword', label: 'New password', autoComplete: 'new-password', description: PASSWORD_RULES_HINT },
  { name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password', description: undefined },
] as const;

export default function ChangePassword() {
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, reset, setError: setFieldError, formState: { isSubmitting } } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    setError(null);
    try {
      await changeOwnPassword(values);
      reset(EMPTY);
      toast.success('Your password is changed.');
    } catch (err) {
      // Suite spec 0012, AC-2: a wrong current password shows under its field with the tries left
      const password = passwordCheckFailure(err);
      if (password?.kind === 'wrong') setFieldError('currentPassword', { message: password.message }, { shouldFocus: true });
      else setError(password?.message ?? apiMessage(err, 'We couldn’t change your password. Try again.'));
    }
  };

  return (
    <Section title="Change password" description="Pick one you don’t use for anything else.">
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <div className="flex flex-col gap-5">
          {FIELDS.map(({ name, label, autoComplete, description }) => (
            <Controller key={name} control={control} name={name} render={({ field, fieldState }) => (
              <Field label={label} required description={description} error={fieldState.error?.message}>
                {(props) => <PasswordInput {...field} {...props} autoComplete={autoComplete} />}
              </Field>
            )} />
          ))}
        </div>
        {error && <FormAlert message={error} />}
        <div className="flex justify-end">
          <Button type="submit" className="w-full sm:w-auto" loading={isSubmitting}>{isSubmitting ? 'Changing password' : 'Change password'}</Button>
        </div>
      </form>
    </Section>
  );
}
