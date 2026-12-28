import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';

export type FlowResponse = { csrf: string };
export type RegistrationOptionsResponse = {
  ceremony: 'registration';
  options: PublicKeyCredentialCreationOptionsJSON;
};
export type AuthenticationOptionsResponse = {
  ceremony: 'authentication';
  options: PublicKeyCredentialRequestOptionsJSON;
};

export type OptionsResponse = RegistrationOptionsResponse | AuthenticationOptionsResponse;
