'use client';

import { useState, type ReactNode } from 'react';
import {
  Button,
  Checkbox,
  Description,
  FieldError,
  Input,
  InputGroup,
  InputOTP,
  Label,
  ListBox,
  Radio,
  RadioGroup,
  Select,
  Switch,
  TextField,
} from '@heroui/react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  LockPasswordIcon,
  SmartPhone01Icon,
  ViewIcon,
  ViewOffSlashIcon,
} from '@hugeicons/core-free-icons';
import { cn } from '../../utils';

export interface FormFieldProps {
  label?: string;
  description?: string;
  error?: string | null;
  isRequired?: boolean;
  children: ReactNode;
  className?: string;
}

export function FormError({ error }: { error?: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-xs font-medium text-danger">
      {error}
    </p>
  );
}

export function FormField({
  label,
  description,
  error,
  isRequired,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label ? (
        <span className="text-sm font-medium text-foreground">
          {label}
          {isRequired ? <span className="ml-0.5 text-danger">*</span> : null}
        </span>
      ) : null}
      {children}
      {description ? <span className="text-xs text-muted">{description}</span> : null}
      <FormError error={error} />
    </div>
  );
}

export interface AppInputProps {
  name?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  description?: string;
  error?: string | null;
  isRequired?: boolean;
  isDisabled?: boolean;
  autoComplete?: string;
  className?: string;
}

export function AppInput({
  name,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  description,
  error,
  isRequired,
  isDisabled,
  autoComplete,
  className,
}: AppInputProps) {
  return (
    <TextField
      name={name}
      value={value}
      onChange={onChange}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={Boolean(error)}
      type={type}
      className={cn('w-full', className)}
    >
      <Label>{label}</Label>
      <Input placeholder={placeholder} autoComplete={autoComplete} className="w-full" />
      {description ? <Description>{description}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}

export interface PasswordInputProps {
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  description?: string;
  error?: string | null;
  isRequired?: boolean;
  isDisabled?: boolean;
  autoComplete?: string;
  className?: string;
}

export function PasswordInput({
  name = 'password',
  label = 'Password',
  value,
  onChange,
  placeholder,
  description,
  error,
  isRequired,
  isDisabled,
  autoComplete = 'current-password',
  className,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      name={name}
      value={value}
      onChange={onChange}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={Boolean(error)}
      type={visible ? 'text' : 'password'}
      className={cn('w-full', className)}
    >
      <Label>{label}</Label>
      <InputGroup className="w-full">
        <InputGroup.Prefix className="pl-3 text-muted">
          <HugeiconsIcon icon={LockPasswordIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
        </InputGroup.Prefix>
        <InputGroup.Input placeholder={placeholder} autoComplete={autoComplete} />
        <InputGroup.Suffix className="pr-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            isIconOnly
            onPress={() => setVisible((prev) => !prev)}
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? (
              <HugeiconsIcon
                icon={ViewOffSlashIcon}
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : (
              <HugeiconsIcon icon={ViewIcon} size={16} strokeWidth={1.75} aria-hidden="true" />
            )}
          </Button>
        </InputGroup.Suffix>
      </InputGroup>
      {description ? <Description>{description}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}

export interface PhoneInputProps {
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  description?: string;
  error?: string | null;
  isRequired?: boolean;
  isDisabled?: boolean;
  className?: string;
}

export function PhoneInput({
  name = 'phoneNumber',
  label = 'Phone Number',
  value,
  onChange,
  placeholder,
  description,
  error,
  isRequired = true,
  isDisabled,
  className,
}: PhoneInputProps) {
  return (
    <TextField
      name={name}
      value={value}
      onChange={onChange}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isInvalid={Boolean(error)}
      type="tel"
      className={cn('w-full', className)}
    >
      <Label>{label}</Label>
      <InputGroup className="w-full">
        <InputGroup.Prefix className="pl-3 text-muted">
          <HugeiconsIcon icon={SmartPhone01Icon} size={16} strokeWidth={1.75} aria-hidden="true" />
        </InputGroup.Prefix>
        <InputGroup.Input placeholder={placeholder} inputMode="tel" autoComplete="tel" />
      </InputGroup>
      {description ? <Description>{description}</Description> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </TextField>
  );
}

export interface OtpInputProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  length?: number;
  error?: string | null;
  isDisabled?: boolean;
  className?: string;
}

export function OtpInput({
  label = 'Verification Code',
  value,
  onChange,
  length = 6,
  error,
  isDisabled,
  className,
}: OtpInputProps) {
  const firstHalf = Math.ceil(length / 2);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? <Label>{label}</Label> : null}
      <InputOTP
        maxLength={length}
        value={value}
        onChange={onChange}
        isDisabled={isDisabled}
        isInvalid={Boolean(error)}
      >
        <InputOTP.Group>
          {Array.from({ length: firstHalf }).map((_, i) => (
            <InputOTP.Slot key={i} index={i} />
          ))}
        </InputOTP.Group>
        <InputOTP.Separator />
        <InputOTP.Group>
          {Array.from({ length: length - firstHalf }).map((_, i) => (
            <InputOTP.Slot key={firstHalf + i} index={firstHalf + i} />
          ))}
        </InputOTP.Group>
      </InputOTP>
      <FormError error={error} />
    </div>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface AppSelectProps {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  isDisabled?: boolean;
  className?: string;
}

export function AppSelect({
  label,
  placeholder = 'Select an option',
  value,
  onChange,
  options,
  isDisabled,
  className,
}: AppSelectProps) {
  return (
    <Select
      className={cn('w-full', className)}
      placeholder={placeholder}
      selectedKey={value || null}
      onSelectionChange={(key) => {
        if (key !== null) onChange(String(key));
      }}
      isDisabled={isDisabled}
    >
      <Label>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox>
          {options.map((option) => (
            <ListBox.Item key={option.value} id={option.value} textValue={option.label}>
              {option.label}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

export interface AppCheckboxProps {
  label: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  isDisabled?: boolean;
  className?: string;
}

export function AppCheckbox({
  label,
  isSelected,
  onChange,
  isDisabled,
  className,
}: AppCheckboxProps) {
  return (
    <Checkbox
      isSelected={isSelected}
      onChange={onChange}
      isDisabled={isDisabled}
      className={className}
    >
      <Checkbox.Control>
        <Checkbox.Indicator />
      </Checkbox.Control>
      <Checkbox.Content>
        <Label>{label}</Label>
      </Checkbox.Content>
    </Checkbox>
  );
}

export interface AppRadioGroupProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  isDisabled?: boolean;
  className?: string;
}

export function AppRadioGroup({
  label,
  value,
  onChange,
  options,
  isDisabled,
  className,
}: AppRadioGroupProps) {
  return (
    <RadioGroup value={value} onChange={onChange} isDisabled={isDisabled} className={className}>
      <Label>{label}</Label>
      {options.map((option) => (
        <Radio key={option.value} value={option.value}>
          <Radio.Control>
            <Radio.Indicator />
          </Radio.Control>
          <Radio.Content>
            <Label>{option.label}</Label>
          </Radio.Content>
        </Radio>
      ))}
    </RadioGroup>
  );
}

export interface AppSwitchProps {
  label: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  isDisabled?: boolean;
  className?: string;
}

export function AppSwitch({ label, isSelected, onChange, isDisabled, className }: AppSwitchProps) {
  return (
    <Switch
      isSelected={isSelected}
      onChange={onChange}
      isDisabled={isDisabled}
      className={className}
    >
      <Switch.Control>
        <Switch.Thumb />
      </Switch.Control>
      <Switch.Content>
        <Label>{label}</Label>
      </Switch.Content>
    </Switch>
  );
}
