import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconSymbol } from '@/src/components/ui/icon-symbol';
import { AuthService } from '@/src/services/auth-service';
import { checkCitizenLoginVerification } from '@/src/services/citizen-verification-gate';
import { VerificationRequiredModal } from '../components/VerificationRequiredModal';
import { styles } from '../styles/VerifyPhoneScreen.styles';

export function VerifyPhoneScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ phone?: string; identifier?: string; email?: string; citizen_user_id?: string }>();
  const insets = useSafeAreaInsets();
  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? 24 : 20) + 12;
  
  const targetPhone = params.phone || params.identifier || 'your mobile number';
  const citizenUserId = params.citizen_user_id || '';
  const email = params.email || '';

  const [otp, setOtp] = useState<string[]>(['', '', '', '', '', '']);
  const inputRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);
  const [verificationGate, setVerificationGate] = useState<{
    visible: boolean;
    reason: 'unverified' | 'unreachable';
    verificationStatus?: string;
    message: string;
  }>({
    visible: false,
    reason: 'unverified',
    message: '',
  });

  const handleOtpChange = (text: string, index: number) => {
    if (errorMessage) setErrorMessage(null);
    const newOtp = [...otp];
    newOtp[index] = text;
    setOtp(newOtp);

    // Auto focus next input
    if (text && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResend = async () => {
    try {
      await AuthService.resendOtp(targetPhone, 'Registration');
    } catch {}
    Alert.alert('Code Resent', `A new 6-digit SMS verification code was sent to ${targetPhone}.`);
  };

  const handleVerifyAndComplete = async () => {
    const code = otp.join('');
    if (code.length < 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    const res = await AuthService.verifyOtp(targetPhone, code, 'Registration');

    if (res.status === 'success' || res.status === 'otp_required') {
      const currentUser = AuthService.getCurrentUser();
      const parsedUserId = Number(citizenUserId || currentUser.citizen_user_id || 0) || null;
      const resolvedEmail = email || currentUser.email || '';
      const verificationCheck = await checkCitizenLoginVerification({
        citizenUserId: parsedUserId,
        email: resolvedEmail || targetPhone,
        token: res.token || AuthService.getAuthToken(),
      });
      setIsLoading(false);

      if (!verificationCheck.allowed) {
        if (verificationCheck.reason === 'unreachable') {
          AuthService.clearCurrentUser();
        }
        setVerificationGate({
          visible: true,
          reason: verificationCheck.reason,
          verificationStatus: verificationCheck.verificationStatus,
          message: verificationCheck.message,
        });
        return;
      }

      await AuthService.promoteToVerifiedSession({
        email: resolvedEmail || undefined,
        phone: targetPhone,
        citizen_user_id: parsedUserId ?? undefined,
        token: res.token || AuthService.getAuthToken() || undefined,
      });

      setIsRedirecting(true);
      setTimeout(() => {
        router.replace({
          pathname: '/(tabs)',
          params: {
            phone: targetPhone,
            email: resolvedEmail,
            citizenUserId: citizenUserId,
            isGuest: 'false',
          },
        } as any);
      }, 800);
    } else {
      setIsLoading(false);
      setErrorMessage(res.message || 'Invalid or expired SMS verification code. Please check and try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardContainer}>
        
        {/* Top Back Nav Bar */}
        <View style={[styles.topNav, { paddingTop: topPadding }]}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}>
            <IconSymbol name="chevron.right" size={24} color="#0F172A" style={styles.backIcon} />
          </TouchableOpacity>
        </View>

        {/* Step Progress Bar (Step 2 of 2) */}
        <View style={styles.progressContainer}>
          <View style={styles.progressInactive} />
          <View style={styles.progressActive} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          
          {/* Dedicated Title & Subtitle for Phone */}
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <Image
              source={require('@/assets/images/verify-otp.png')}
              style={{ width: 170, height: 170, marginBottom: 8 }}
              resizeMode="contain"
            />
            <Text style={[styles.screenTitle, { textAlign: 'center' }]}>Verify Your Mobile Number</Text>
            <Text style={[styles.screenSubtitle, { textAlign: 'center' }]}>
              We sent a 6-digit verification code to your mobile number{' '}
              <Text style={styles.boldText}>{targetPhone}</Text>.{'\n'}
              Enter the code below to activate your account.
            </Text>
          </View>

          {/* 6 Square OTP Inputs */}
          <View style={styles.otpRow}>
            {otp.map((digit, idx) => (
              <TextInput
                key={idx}
                ref={(ref) => {
                  inputRefs.current[idx] = ref;
                }}
                style={[styles.otpBox, digit ? styles.otpBoxFilled : null]}
                maxLength={1}
                keyboardType="number-pad"
                value={digit}
                onChangeText={(text) => handleOtpChange(text, idx)}
                onKeyPress={(e) => handleKeyPress(e, idx)}
                textAlign="center"
                editable={!isLoading && !isRedirecting}
              />
            ))}
          </View>

          {/* Error Message */}
          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          {/* Resend Link */}
          <View style={styles.resendRow}>
            <Text style={styles.resendText}>
              Didn&apos;t receive the SMS code?{' '}
              <Text style={styles.resendLink} onPress={handleResend}>
                Resend now
              </Text>
            </Text>
          </View>
        </ScrollView>

        {/* Bottom Fixed Action Button */}
        <View style={styles.bottomContainer}>
          <TouchableOpacity
            style={[styles.verifyButton, (isLoading || isRedirecting) && styles.disabledButton]}
            onPress={handleVerifyAndComplete}
            disabled={isLoading || isRedirecting}
            activeOpacity={0.85}>
            {isLoading || isRedirecting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.verifyButtonText}>Verify and Complete Sign In</Text>
            )}
          </TouchableOpacity>
        </View>
        <VerificationRequiredModal
          visible={verificationGate.visible}
          reason={verificationGate.reason}
          verificationStatus={verificationGate.verificationStatus}
          message={verificationGate.message}
          onVerifyNow={() => {
            setVerificationGate((prev) => ({ ...prev, visible: false }));
            router.replace('/(auth)/verify-citizen' as any);
          }}
          onRetry={() => {
            setVerificationGate((prev) => ({ ...prev, visible: false }));
            void handleVerifyAndComplete();
          }}
          onContinueAsGuest={() => {
            setVerificationGate((prev) => ({ ...prev, visible: false }));
            AuthService.setGuestMode(true);
            router.replace({
              pathname: '/(tabs)',
              params: { isGuest: 'true' },
            } as any);
          }}
          onBackToLogin={() => {
            setVerificationGate((prev) => ({ ...prev, visible: false }));
            AuthService.clearCurrentUser();
            router.replace('/(auth)' as any);
          }}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
